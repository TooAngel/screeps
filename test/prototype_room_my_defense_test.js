const {createRoom} = require('./test_setup');
const assert = require('assert');

describe('Defense', () => {
  const originalPlayers = Memory.players;
  const originalNotify = Game.notify;
  let room;
  let safeModes;
  let notifications;

  /**
   * setHostiles
   * @param {string[]} usernames - The owners of the hostile creeps
   */
  function setHostiles(...usernames) {
    const creeps = usernames.map((username) => ({owner: {username}}));
    room.find = (type, opts = {}) => type === FIND_HOSTILE_CREEPS ? creeps.filter(opts.filter || (() => true)) : [];
  }

  beforeEach(() => {
    safeModes = 0;
    notifications = [];
    Memory.players = {enemy: {reputation: -100}, friend: {reputation: 100}};
    Game.notify = (message) => notifications.push(message);
    room = createRoom();
    room.executeEveryTicks = () => true;
    room.spawnDefender = () => {};
    room.memory.attackTimer = 101;
    room.controller.activateSafeMode = () => {
      safeModes++;
    };
  });

  afterEach(() => {
    Memory.players = originalPlayers;
    Game.notify = originalNotify;
  });

  it('activates the safe mode when a player attacks', () => {
    setHostiles('enemy');
    room.checkForSafeMode();
    assert.equal(safeModes, 1);
  });

  it('does not activate the safe mode at the beginning of an attack', () => {
    room.memory.attackTimer = 100;
    setHostiles('enemy');
    room.checkForSafeMode();
    assert.equal(safeModes, 0);
  });

  it('does not activate the safe mode for invaders and friends', () => {
    setHostiles('Invader', 'friend');
    room.checkForSafeMode();
    assert.equal(safeModes, 0);
  });

  it('notifies about an attacking player, also when invaders are in the room', () => {
    setHostiles('Invader', 'enemy');
    room.handleDefence(room.findEnemies());
    assert.equal(notifications.length, 1);
    assert.ok(notifications[0].includes('Under attack from enemy'));
  });

  it('does not notify about invaders', () => {
    setHostiles('Invader');
    room.handleDefence(room.findEnemies());
    assert.deepStrictEqual(notifications, []);
  });
});
