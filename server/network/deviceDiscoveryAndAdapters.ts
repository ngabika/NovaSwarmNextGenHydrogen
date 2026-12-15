export {
  extractTargetHost,
  isPrivateLanTarget,
  lookupOuiVendor,
  inferDeviceTypeAndAdapter,
  discoverLanDevicesSafe,
  saveDeviceCredentialsSafe,
} from './deviceDiscoveryAndAdapters/part1';
export type {
  DiscoveryProbes,
  AdapterTransportOverrides,
  AdapterExecutionContext,
  DeviceAdapter,
} from './deviceDiscoveryAndAdapters/part1';
export {
  DEVICE_ADAPTERS,
  executeDeviceControl,
  undoDeviceAction,
  inferRoomForDevice,
  assignDeviceToRoom,
  suggestRoomsForDevices,
  recordHabitAction,
} from './deviceDiscoveryAndAdapters/part2';
export {
  detectHabitPatternsAndProposeAutomations,
  resolveHabitProposal,
} from './deviceDiscoveryAndAdapters/part3';
