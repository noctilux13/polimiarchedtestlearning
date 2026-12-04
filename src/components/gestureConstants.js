export const GESTURE_STATES = {
  NO_HAND: 'NO_HAND',
  HAND_DETECTED: 'HAND_DETECTED',
  GESTURE_CANDIDATE: 'GESTURE_CANDIDATE',
  GESTURE_CONFIRMED: 'GESTURE_CONFIRMED',
  COOLDOWN: 'COOLDOWN'
};

export const REQUIRED_STABLE_FRAMES = 3;

export const ROTATION_PRESETS = [
  { val: 0.6, label: '0.6x 微操' },
  { val: 1.0, label: '1.0x 标准' },
  { val: 1.5, label: '1.5x 灵敏' },
  { val: 2.0, label: '2.0x 极速' }
];

export const ZOOM_PRESETS = [
  { val: 0.6, label: '0.6x 细腻' },
  { val: 1.0, label: '1.0x 均衡' },
  { val: 1.5, label: '1.5x 灵敏' },
  { val: 2.0, label: '2.0x 跨越' }
];

export function getRotationSensitivityLabel(s) {
  if (s <= 0.7) return '微操细腻';
  if (s <= 1.2) return '标准适中';
  if (s <= 1.7) return '灵敏宽幅';
  return '极速大跨度';
}

export function getZoomSensitivityLabel(s) {
  if (s <= 0.7) return '精细微调';
  if (s <= 1.2) return '标准适中';
  if (s <= 1.7) return '快速缩放';
  return '大幅跨越';
}

// MediaPipe 21 Hand Landmarks Connections
export const HAND_CONNECTIONS = [
  // Thumb
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Index
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Middle
  [0, 9], [9, 10], [10, 11], [11, 12],
  // Ring
  [0, 13], [13, 14], [14, 15], [15, 16],
  // Pinky
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Palm base ring
  [5, 9], [9, 13], [13, 17]
];
