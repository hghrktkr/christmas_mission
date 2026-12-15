const roomSpawn = { x: -811, y: 71, z: 745 };
const stageStart = { x: -804, y: 71, z: 758 };
export const mission1Config = {
    lv1: {
        spawnPointRoom: roomSpawn,
        spawnPointStage: { x: -813, y: 71, z: 749 },
        // 開始マスから X・Z ともに +1 ～ +9 が出題範囲。原点は床の最小座標。
        stageOrigin: { x: -812, y: 70, z: 750 },
        stageOffset: { x: 8, y: 0, z: 8 }, // size = origin + offset
        rule: {
            requiredSurvivals: 5,
            maxDeaths: 3,
            timeLimitSeconds: 7,
            randomRotate: false,
        },
    },
    lv2: {
        spawnPointRoom: roomSpawn,
        spawnPointStage: stageStart,
        stageOrigin: { x: -813, y: 70, z: 749 },
        stageOffset: { x: 9, y: 0, z: 9 },
        rule: {
            requiredSurvivals: 5,
            maxDeaths: 3,
            timeLimitSeconds: 15,
            randomRotate: true,
        },
    },
    lv3: {
        spawnPointRoom: roomSpawn,
        spawnPointStage: stageStart,
        stageOrigin: { x: -811, y: 70, z: 743 },
        stageOffset: { x: 13, y: 9, z: 21 },
        floorScan: {
            offsets: [0, 4, 8, 9],
            blockIds: ["minecraft:green_concrete", "minecraft:red_concrete", "minecraft:yellow_concrete"],
        },
        rule: {
            requiredSurvivals: 5,
            maxDeaths: 3,
            timeLimitSeconds: 20,
            randomRotate: true,
        },
    },
};
//# sourceMappingURL=mission1Config.js.map