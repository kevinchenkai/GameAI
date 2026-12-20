/** 教学提示文案。何时出现由模拟决定（snapshot.prompt / prompt 事件），样式与动画归 UI。 */
export const PROMPTS: Readonly<Record<string, { touch: string; desktop: string }>> = Object.freeze({
  'lift-to-fire': { touch: '抬指齐射', desktop: '松开左键或按空格齐射' },
  'lock-core': { touch: '锁住舰腹，击碎弹幕', desktop: '锁住舰腹，击碎弹幕' },
})
