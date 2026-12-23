import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOTAL_STAGES,
  canArmBeacon,
  canEvacuate,
  canRestoreRelay,
  canUnlockEgress,
  getMissionStage,
} from '../src/mission.js';

const initial = () => ({
  hasCard: false,
  fuses: 0,
  relayPowered: false,
  hasBeacon: false,
  beaconArmed: false,
  gateOpen: false,
});

test('mission advances through all seven objectives in order', () => {
  const state = initial();
  assert.equal(getMissionStage(state), 1);
  state.hasCard = true;
  assert.equal(getMissionStage(state), 2);
  state.fuses = 1;
  assert.equal(getMissionStage(state), 2);
  state.fuses = 2;
  assert.equal(getMissionStage(state), 3);
  state.relayPowered = true;
  assert.equal(getMissionStage(state), 4);
  state.hasBeacon = true;
  assert.equal(getMissionStage(state), 5);
  state.beaconArmed = true;
  assert.equal(getMissionStage(state), 6);
  state.gateOpen = true;
  assert.equal(getMissionStage(state), 7);
  assert.equal(TOTAL_STAGES, 7);
});

test('relay cannot be restored without keycard and both fuses', () => {
  const state = initial();
  assert.equal(canRestoreRelay(state), false);
  state.hasCard = true;
  assert.equal(canRestoreRelay(state), false);
  state.fuses = 2;
  assert.equal(canRestoreRelay(state), true);
  state.relayPowered = true;
  assert.equal(canRestoreRelay(state), false);
});

test('beacon arming and egress unlock enforce prerequisites', () => {
  const state = initial();
  assert.equal(canArmBeacon(state), false);
  assert.equal(canUnlockEgress(state), false);
  state.relayPowered = true;
  assert.equal(canArmBeacon(state), false);
  state.hasBeacon = true;
  assert.equal(canArmBeacon(state), true);
  state.beaconArmed = true;
  assert.equal(canUnlockEgress(state), false);
  state.hasCard = true;
  assert.equal(canUnlockEgress(state), true);
  state.gateOpen = true;
  assert.equal(canUnlockEgress(state), false);
  assert.equal(canEvacuate(state), true);
});
