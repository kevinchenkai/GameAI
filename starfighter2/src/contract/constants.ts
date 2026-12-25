/** 接口版本。字段语义变化时升版本，并在 docs/CONTRACTS.md 记录。 */
export const CONTRACT_VERSION = '0.6.0'

/** 逻辑战场尺寸（逻辑像素）。所有层共用这套屏幕坐标，原点左上，y 向下。 */
export const FIELD_W = 480
export const FIELD_H = 720

/** 模拟步频。所有模拟时间以 tick 计。 */
export const TICK_HZ = 60

/** InputIntent 拖动位移的定点倍数：dragDx = 逻辑像素 × DRAG_UNIT，取整。 */
export const DRAG_UNIT = 16

/** 回放每隔多少 tick 记录一次状态哈希。 */
export const HASH_INTERVAL = 60

/** 回放最长 tick 数（10 分钟）。解码前先按此校验，防止超长文件展开。 */
export const MAX_REPLAY_TICKS = 36_000

/** M1 的冲刺预告时长和双砧炮口横向偏移。模型和事件使用同一套逻辑单位。 */
export const PIKE_WARNING_TICKS = 42
export const BASTION_GUN_X = 14
