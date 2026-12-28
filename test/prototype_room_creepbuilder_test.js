const {createRoom} = require('./test_setup');
const assert = require('assert');
const {handleQuests} = require('../src/quests_host');

describe('Room.prototype.checkRoleToSpawn', () => {
  let room;
  let originalRooms;
  let originalMap;
  let originalQuests;

  beforeEach(() => {
    originalRooms = Game.rooms;
    originalMap = Game.map;
    originalQuests = Memory.quests;
    room = createRoom();
    Game.rooms = {[room.name]: room};
    Game.map = {getRoomStatus: () => ({status: 'normal'})};
  });

  afterEach(() => {
    Game.rooms = originalRooms;
    Game.map = originalMap;
    Memory.quests = originalQuests;
  });

  it('queues a creep for the own room without options', () => {
    assert.equal(room.checkRoleToSpawn('scout'), 1);

    assert.deepStrictEqual(room.memory.queue, [{
      role: 'scout',
      routing: {targetRoom: 'W1N1', targetId: undefined},
      base: 'W1N1',
      time: Game.time,
    }]);
  });

  it('maps every option to its place in the queue entry', () => {
    room.checkRoleToSpawn('reserver', 1, {
      targetId: 'controllerId',
      targetRoom: 'W2N1',
      base: 'W3N1',
      additionalMemory: {extra: 'value'},
    });

    assert.deepStrictEqual(room.memory.queue, [{
      role: 'reserver',
      routing: {targetRoom: 'W2N1', targetId: 'controllerId'},
      base: 'W3N1',
      time: Game.time,
      extra: 'value',
    }]);
  });

  it('does not queue the same creep twice', () => {
    room.checkRoleToSpawn('sourcer', 1, {targetId: 'sourceId', targetRoom: 'W1N1'});

    assert.equal(room.checkRoleToSpawn('sourcer', 1, {targetId: 'sourceId', targetRoom: 'W1N1'}), false);
    assert.equal(room.memory.queue.length, 1);
  });

  it('does not queue when base and target room have a different status', () => {
    Game.map.getRoomStatus = (name) => ({status: name === 'W1N1' ? 'normal' : 'novice'});

    assert.equal(room.checkRoleToSpawn('reserver', 1, {targetRoom: 'W2N1'}), false);
    assert.equal(room.memory.queue.length, 0);
  });

  it('queues the quester with the quest id', () => {
    Memory.quests = {
      questId: {id: 'questId', room: 'W2N1', origin: 'W1N1', check: Game.time - 1, end: Game.time + 1000},
    };

    handleQuests();

    assert.equal(room.memory.queue.length, 1);
    const entry = room.memory.queue[0];
    assert.equal(entry.role, 'quester');
    assert.equal(entry.questId, 'questId');
    assert.equal(entry.base, 'W1N1');
    assert.deepStrictEqual(entry.routing, {targetRoom: 'W2N1', targetId: undefined});
  });

  it('keeps the quest id when a quester is respawned', () => {
    room.memory.queue = [];
    const quester = Object.create(Creep.prototype);
    quester.memory = {role: 'quester', base: 'W1N1', questId: 'questId', routing: {targetRoom: 'W2N1'}};

    quester.respawnMe();

    assert.equal(room.memory.queue[0].questId, 'questId');
  });

  it('lets the quester find its quest by the quest id', () => {
    Memory.quests = {questId: {id: 'questId', quest: 'other'}};
    let suicided = false;
    const quester = {
      memory: {questId: 'questId'},
      setNextSpawn: () => {},
      spawnReplacement: () => {},
      moveRandom: () => {},
      log: () => {},
      suicide: () => {
        suicided = true;
      },
    };

    roles.quester.action(quester);
    assert.equal(suicided, false);

    quester.memory.questId = 'unknown';
    roles.quester.action(quester);
    assert.equal(suicided, true);
  });

  it('queues the carry of a sourcer without the carry settings', () => {
    room.getSettings = () => ({amount: [1, 1], prefixString: ''});
    room.hasSpawnCapacity = () => true;
    const sourcer = Object.create(Creep.prototype);
    sourcer.memory = {base: 'W1N1', routing: {targetId: 'sourceId', targetRoom: 'W2N1'}};
    sourcer.body = [{type: WORK}];
    sourcer.pos = {
      lookFor: () => [{amount: 1000}],
      findInRange: () => [],
      findInRangeCarryWithSameTargetPower: () => [],
    };

    sourcer.spawnCarry();

    assert.deepStrictEqual(room.memory.queue, [{
      role: 'carry',
      routing: {targetRoom: 'W2N1', targetId: 'sourceId'},
      base: 'W1N1',
      time: Game.time,
    }]);
  });
});
