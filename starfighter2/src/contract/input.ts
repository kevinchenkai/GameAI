/** 玩家主动发射的来源。系统取消（pointercancel、失焦、隐藏）不产生任何来源。 */
export type ManualFire = 'lift' | 'mouse' | 'key'

/**
 * 设备输入 → 模拟。驱动循环每个 tick 恰好提交一个。
 *
 * - 一帧补多个 tick 时，拖动位移与 fire 只放进第一个 tick，其余为 0 / null；
 *   持续按键（axisX/axisY）与 pointerDown 每个 tick 保持。
 * - 所有数值为整数，回放逐位可复现。模拟端会再规范化一次（取整、钳位），
 *   所以录制值与实际生效值一致。
 * - 暂停、重开、音效开关不经过模拟，由外层流程处理。
 */
export interface InputIntent {
  /** 本 tick 拖动位移，单位 1/DRAG_UNIT 逻辑像素，整数，未乘灵敏度（模拟端乘）。 */
  dragDx: number
  dragDy: number
  /** 键盘方向。 */
  axisX: -1 | 0 | 1
  axisY: -1 | 0 | 1
  /** 主指针或鼠标左键是否按住。只用于统计和规则，不移动战机。 */
  pointerDown: boolean
  /** 本 tick 的主动发射边沿。null 表示无。 */
  fire: ManualFire | null
}

export const IDLE_INPUT: Readonly<InputIntent> = Object.freeze({
  dragDx: 0, dragDy: 0, axisX: 0, axisY: 0, pointerDown: false, fire: null,
})
