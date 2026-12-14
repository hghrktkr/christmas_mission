/**
 * ストーリーの進行状態
 */
export var StoryState;
(function (StoryState) {
    StoryState["OPENING"] = "OPENING";
    StoryState["MISSION1_INTRO"] = "MISSION1_INTRO";
    StoryState["MISSION_1"] = "MISSION_1";
    StoryState["MISSION1_CLEARED"] = "MISSION1_CLEARED";
    StoryState["MISSION2_INTRO"] = "MISSION2_INTRO";
    StoryState["MISSION_2"] = "MISSION_2";
    StoryState["MISSION2_CLEARED"] = "MISSION2_CLEARED";
    StoryState["MISSION3_INTRO"] = "MISSION3_INTRO";
    StoryState["MISSION_3"] = "MISSION_3";
    StoryState["MISSION3_CLEARED"] = "MISSION3_CLEARED";
    StoryState["ENDING"] = "ENDING";
})(StoryState || (StoryState = {}));
/**
 * Dynamic Property
 */
export const STORY_PROGRESS_PROPERTY = "edu:story_progress";
/**
 * 初期クリア状況
 */
export const DEFAULT_MISSION_CLEAR_DATA = {
    lv1: false,
    lv2: false,
    lv3: false,
};
/**
 * 初期ストーリー進行状況
 */
export const DEFAULT_STORY_PROGRESS = {
    state: StoryState.OPENING,
    missions: {
        mission1: { ...DEFAULT_MISSION_CLEAR_DATA },
        mission2: { ...DEFAULT_MISSION_CLEAR_DATA },
        mission3: { ...DEFAULT_MISSION_CLEAR_DATA },
    },
};
/**
 * ミッションのクリア状況を取得
 */
export function isMissionCleared(clearData) {
    return clearData.lv1;
}
//# sourceMappingURL=storyConfig.js.map