const {createRoom} = require('./test_setup');
const assert = require('assert');
const {handleQuests, checkQuestForAcceptance} = require('../src/quests_host');
const {checkAppliedQuestForAcceptance, haveActiveQuest} = require('../src/quests_player');

describe('Quests', () => {
  const original = {};
  let room;
  let sent;

  /**
   * getColumn - `W5N1` => 5, all rooms of the tests are in one row
   * @param {string} roomName
   * @return {number}
   */
  function getColumn(roomName) {
    return parseInt(roomName.slice(1), 10);
  }

  beforeEach(() => {
    Object.assign(original, {
      rooms: Game.rooms, map: Game.map, time: Game.time,
      quests: Memory.quests, players: Memory.players, data: global.data,
    });
    sent = [];
    room = createRoom({name: 'W1N1'});
    room.terminal = {
      send: (resource, amount, target, description) => {
        sent.push({target, message: JSON.parse(description)});
        return OK;
      },
    };
    Game.time = 1000;
    Game.rooms = {W1N1: room};
    Game.map = {
      getRoomStatus: () => ({status: 'normal'}),
      getRoomLinearDistance: (from, to) => Math.abs(getColumn(from) - getColumn(to)),
    };
    Memory.quests = {};
    Memory.players = {};
    global.data = {rooms: {}};
  });

  afterEach(() => {
    Game.rooms = original.rooms;
    Game.map = original.map;
    Game.time = original.time;
    Memory.quests = original.quests;
    Memory.players = original.players;
    global.data = original.data;
  });

  /**
   * apply - A player in `from` applies for the quest `id`
   * @param {string} id
   * @param {string} from
   * @return {boolean|undefined}
   */
  function apply(id, from = 'W5N1') {
    return checkQuestForAcceptance({
      sender: {username: 'player'},
      from: from,
      to: 'W1N1',
      description: JSON.stringify({type: 'quest', action: 'apply', id: id}),
    });
  }

  /**
   * createQuester
   * @param {string} questId
   * @param {number} roads - The amount of roads in the quest room
   * @return {object}
   */
  function createQuester(questId, roads) {
    const quester = {
      memory: {role: 'quester', questId: questId},
      room: {
        findConstructionSites: () => [],
        findPropertyFilter: () => new Array(roads).fill({}),
      },
      suicided: false,
      setNextSpawn: () => {},
      spawnReplacement: () => {},
      moveRandom: () => {},
      log: () => {},
      suicide: () => {
        quester.suicided = true;
      },
    };
    return quester;
  }

  describe('selecting the quest room', () => {
    it('takes the unreserved room closest to the player', () => {
      global.data.rooms = {
        W2N1: {state: 'Unreserved'},
        W5N1: {state: 'Occupied'},
        W6N1: {state: 'Reserved'},
        W7N1: {state: 'Unreserved'},
        W4N1: {},
      };

      apply('questId');

      assert.equal(Memory.quests.questId.room, 'W7N1');
      assert.deepStrictEqual(sent, [{
        target: 'W5N1',
        message: {type: 'quest', id: 'questId', room: 'W7N1', quest: 'buildcs', end: 16000},
      }]);
    });

    it('uses different rooms for parallel quests', () => {
      global.data.rooms = {W5N1: {state: 'Unreserved'}, W6N1: {state: 'Unreserved'}};

      apply('first');
      apply('second');

      assert.equal(Memory.quests.first.room, 'W5N1');
      assert.equal(Memory.quests.second.room, 'W6N1');
    });

    it('does not accept the quest when no room is close to the player', () => {
      global.data.rooms = {W1N1: {state: 'Unreserved'}};

      assert.equal(apply('questId'), false);
      assert.deepStrictEqual(Memory.quests, {});
      assert.deepStrictEqual(sent, []);
    });

    it('does not accept the quest when the quester can not reach the room', () => {
      global.data.rooms = {W30N1: {state: 'Unreserved'}};

      assert.equal(apply('questId', 'W30N1'), false);
      assert.deepStrictEqual(Memory.quests, {});
    });
  });

  describe('running a quest', () => {
    beforeEach(() => {
      global.data.rooms = {W5N1: {state: 'Unreserved'}};
      apply('questId');
      sent = [];
    });

    it('sends the quester to the quest room', () => {
      Game.time++;
      handleQuests();

      assert.equal(room.memory.queue.length, 1);
      assert.equal(room.memory.queue[0].routing.targetRoom, 'W5N1');
      assert.equal(room.memory.queue[0].questId, 'questId');
    });

    it('is won when the roads are built', () => {
      Game.time = Memory.quests.questId.end + 1;
      handleQuests();
      const quester = createQuester('questId', 3);
      roles.quester.action(quester);

      assert.equal(Memory.players.player.reputation, 100);
      assert.deepStrictEqual(sent, [{target: 'W5N1', message: {type: 'quest', id: 'questId', result: 'won'}}]);
      assert.deepStrictEqual(Memory.quests, {});
      assert.equal(quester.suicided, true);
    });

    it('is won when the origin room lost its terminal', () => {
      delete room.terminal;
      Game.time = Memory.quests.questId.end + 1;
      roles.quester.action(createQuester('questId', 3));

      assert.equal(Memory.players.player.reputation, 100);
      assert.deepStrictEqual(Memory.quests, {});
    });

    it('is lost when roads are missing', () => {
      Game.time = Memory.quests.questId.end + 1;
      handleQuests();
      const quester = createQuester('questId', 2);
      roles.quester.action(quester);

      assert.deepStrictEqual(Memory.players, {});
      assert.deepStrictEqual(sent, []);
      assert.deepStrictEqual(Memory.quests, {});
      assert.equal(quester.suicided, true);
    });

    it('is removed when no quester checks the result', () => {
      Game.time = Memory.quests.questId.end + config.quests.timeToJudge + 1;
      handleQuests();

      assert.deepStrictEqual(Memory.quests, {});
    });
  });

  describe('as player', () => {
    it('ignores transactions which are no quests', () => {
      const originalLog = console.log;
      const logs = [];
      console.log = (message) => logs.push(message);
      try {
        for (const description of [undefined, 'some text', 'null', '{"type": "reputation"}']) {
          assert.equal(checkAppliedQuestForAcceptance({description}), false);
        }
      } finally {
        console.log = originalLog;
      }
      assert.deepStrictEqual(logs, []);
    });

    it('has an active quest until the end of the accepted quest', () => {
      global.data.activeQuest = {state: 'applied', tick: Game.time, quest: {id: 'questId'}};
      const accept = {type: 'quest', id: 'questId', room: 'W5N1', quest: 'buildcs', end: 2000};

      assert.equal(checkAppliedQuestForAcceptance({description: JSON.stringify(accept)}), true);
      Game.time = 2000;
      assert.equal(haveActiveQuest(), true);
      Game.time = 2001;
      assert.equal(haveActiveQuest(), false);
    });
  });
});
