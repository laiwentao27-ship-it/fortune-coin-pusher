/**
 * 音效管理器：本阶段为空实现（接口先行，后续接入真实音效资源）。
 * 所有方法在声音关闭时直接返回；开启后目前也不发声，避免无授权音频。
 */
export class SoundManager {
  enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** 金币掉落 */
  coin(): void {
    /* TODO: 接入真实金币音效 */
  }

  /** 按钮点击 */
  click(): void {
    /* TODO: 接入真实点击音效 */
  }

  /** 奖励 / 礼盒 */
  reward(): void {
    /* TODO: 接入真实奖励音效 */
  }

  /** 震台 */
  shake(): void {
    /* TODO: 接入真实震动音效 */
  }
}

export const sound = new SoundManager();
