// 開始ボタン本体を指定し、仕分け用ボタンとは分ける。
export const startButtons = {
    mission1: { x: -814, y: 72, z: 750 },
    mission2: { x: -791, y: 32, z: 754 },
    mission3: { x: -815, y: 81, z: 760 },
};
// 鉄格子の撤去範囲をそのまま進入判定に使う。
export const fireplaces = {
    mission1: {
        bars: [
            { x: -796, y: 71, z: 752 },
            { x: -796, y: 72, z: 755 },
        ],
        destination: { x: -785.5, y: 33, z: 758 },
        arrivalYaw: 180,
    },
    mission2: {
        bars: [
            { x: -786, y: 31, z: 743 },
            { x: -785, y: 32, z: 743 },
        ],
        destination: { x: -798, y: 71, z: 754.5 },
    },
};
//# sourceMappingURL=missionAccess.js.map