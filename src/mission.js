export const TOTAL_STAGES = 7;

export function getMissionStage(state) {
  if (!state.hasCard) return 1;
  if ((state.fuses ?? 0) < 2) return 2;
  if (!state.relayPowered) return 3;
  if (!state.hasBeacon) return 4;
  if (!state.beaconArmed) return 5;
  if (!state.gateOpen) return 6;
  return 7;
}

export function canRestoreRelay(state) {
  return Boolean(state.hasCard && state.fuses >= 2 && !state.relayPowered);
}

export function canArmBeacon(state) {
  return Boolean(state.relayPowered && state.hasBeacon && !state.beaconArmed);
}

export function canUnlockEgress(state) {
  return Boolean(state.hasCard && state.relayPowered && state.hasBeacon && state.beaconArmed && !state.gateOpen);
}

export function canEvacuate(state) {
  return Boolean(state.gateOpen);
}
