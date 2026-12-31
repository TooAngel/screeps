const {createRoom} = require('./test_setup');
const assert = require('assert');

/**
 * Helper to set room data on global.data.rooms.
 * @param {object} room - The room object
 * @param {object} data - The data to set on the room
 */
function setRoomData(room, data) {
  if (!global.data) {
    global.data = {rooms: {}};
  }
  if (!global.data.rooms) {
    global.data.rooms = {};
  }
  global.data.rooms[room.name] = data;
}

describe('Room.prototype.setPosition', () => {
  let room;

  beforeEach(() => {
    room = createRoom();
    global.config = global.config || {layout: {structureAvoid: 0xFF, creepAvoid: 0x100}};
    setRoomData(room, {
      positions: {structure: {}, creep: {}},
      costMatrix: new PathFinder.CostMatrix(),
    });
  });

  it('stores position in structure key by default', () => {
    room.setPosition('testType', {x: 10, y: 10, roomName: 'W1N1'});

    assert.ok(room.data.positions.structure.testType);
    assert.equal(room.data.positions.structure.testType[0].x, 10);
    assert.equal(room.data.positions.structure.testType[0].y, 10);
  });

  it('uses config.layout.structureAvoid as default value', () => {
    const costMatrix = room.data.costMatrix;
    const pos = {x: 10, y: 10, roomName: 'W1N1'};
    const before = costMatrix.get(pos.x, pos.y);
    room.setPosition('testType', pos);
    assert.notEqual(costMatrix.get(pos.x, pos.y), before);
  });

  it('pushes position when firstStructure not specified', () => {
    room.setPosition('type1', {x: 11, y: 11, roomName: 'W1N1'});
    room.setPosition('type1', {x: 12, y: 12, roomName: 'W1N1'});

    assert.equal(room.data.positions.structure.type1.length, 2);
    assert.equal(room.data.positions.structure.type1[0].x, 11);
    assert.equal(room.data.positions.structure.type1[1].x, 12);
  });

  it('pushes when firstStructure is explicitly false', () => {
    room.data.positions.structure.type1 = [{x: 10, y: 10, roomName: 'W1N1'}];
    room.setPosition('type1', {x: 12, y: 12, roomName: 'W1N1'}, {positionType: 'structure', firstStructure: false});

    assert.equal(room.data.positions.structure.type1.length, 2);
    assert.equal(room.data.positions.structure.type1[1].x, 12);
  });

  it('unshifts when firstStructure is true', () => {
    room.data.positions.structure.type1 = [{x: 10, y: 10, roomName: 'W1N1'}];
    room.setPosition('type1', {x: 12, y: 12, roomName: 'W1N1'}, {positionType: 'structure', firstStructure: true});

    assert.equal(room.data.positions.structure.type1.length, 2);
    assert.equal(room.data.positions.structure.type1[0].x, 12);
  });

  it('accepts options object with value, positionType, and firstStructure', () => {
    room.setPosition('type1', {x: 20, y: 20, roomName: 'W1N1'}, {value: 200, positionType: 'creep', firstStructure: true});
    assert.ok(room.data.positions.creep.type1);
    assert.ok(room.data.positions.creep.type1.some((p) => p.x === 20 && p.y === 20));
  });

  it('creates nested key for non-default positionType', () => {
    room.setPosition('myCreep', {x: 14, y: 14, roomName: 'W1N1'}, {positionType: 'creep'});

    assert.ok(room.data.positions.creep.myCreep);
  });

  it('uses provided value parameter on costMatrix', () => {
    const costMatrix = room.data.costMatrix;
    const pos = {x: 15, y: 15, roomName: 'W1N1'};
    room.setPosition('type1', pos, {value: 200});
    assert.equal(costMatrix.get(pos.x, pos.y), 200);
  });

  it('creates nested positionType first level when needed', () => {
    const freshRoom = createRoom();
    global.config = global.config || {layout: {structureAvoid: 0xFF}};
    setRoomData(freshRoom, {
      positions: {structure: {}, creep: {}},
      costMatrix: new PathFinder.CostMatrix(),
    });
    freshRoom.setPosition('myType', {x: 20, y: 20, roomName: 'W1N1'}, {positionType: 'custom'});

    assert.ok(freshRoom.data.positions.custom.myType);
  });
});
