import type { ReactNode } from 'react';

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>{title}</span>
          <button className="modal-close" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function HowToModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="玩法说明" onClose={onClose}>
      <ol className="howto">
        <li>拖动「投币位置」滑块选择落点，再点「投 1 / 5 / 10 枚」或开启自动投币。</li>
        <li>金币从台面上方落下，推板来回推动，把金币推下前缘即得分。</li>
        <li>每掉 1 枚 +1 币、+10 积分；3 秒内连续掉币累计连击，倍率最高 5×。</li>
        <li>金币从左右边缘掉出不计分，请瞄准中间偏前的位置。</li>
        <li>电子屏进度满 500 奖励 +200 币；礼盒进度满 300 生成礼盒，推下来 +150 币并记入图鉴。</li>
        <li>约 3% 概率掉落银色 / 绿色幸运币，积分 5 倍。</li>
        <li>能量每掉 5 枚 +1：震台（50 能量）震落金币，召唤币塔（100 能量）生成一座币塔。</li>
        <li>每天签到、完成每日任务、达成成就都能领金币奖励，奖励直接进余额。</li>
      </ol>
    </Modal>
  );
}

const COLLECTION_ITEMS = [
  { id: 'gold', name: '金币', desc: '最常见的金币，掉落 +1 币、+10 积分。', color: '#f5b81e' },
  { id: 'silver', name: '银币', desc: '幸运币之一，掉落得 5 倍积分。', color: '#d7dee8' },
  { id: 'green', name: '幸运币', desc: '绿色幸运币，掉落得 5 倍积分。', color: '#39d98a' },
  { id: 'gift', name: '礼盒', desc: '礼盒进度满 300 生成，推下台面 +150 币。', color: '#ff7a1a' },
  { id: 'golden', name: '七日金币', desc: '连续签到 7 天获得的特殊金币，闪耀着七日坚持的光芒。', color: '#ffd700' },
];

export function CollectionModal({
  collected,
  giftCount = 0,
  onClose,
}: {
  collected: string[];
  giftCount?: number;
  onClose: () => void;
}) {
  return (
    <Modal title="图鉴" onClose={onClose}>
      <div className="collection">
        {COLLECTION_ITEMS.map((item) => {
          const got = collected.includes(item.id);
          return (
            <div key={item.id} className={`collection-item ${got ? '' : 'locked'}`}>
              <span className="collection-dot" style={{ background: item.color }} />
              <div>
                <div className="collection-name">
                  {item.name} {got ? '· 已收集' : '· 未收集'}
                  {item.id === 'gift' && got ? ` · 已收集 ${giftCount} 个` : ''}
                </div>
                <div className="collection-desc">{item.desc}</div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="modal-note">图鉴随存档保存，特殊金币与礼盒掉落后自动点亮。</p>
    </Modal>
  );
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="规则奖表" onClose={onClose}>
      <table className="rules-table">
        <tbody>
          <tr>
            <td>普通金币掉落</td>
            <td>+1 币、+10 积分（×连击倍率）</td>
          </tr>
          <tr>
            <td>银币 / 幸运币掉落</td>
            <td>积分 5 倍</td>
          </tr>
          <tr>
            <td>连击倍率</td>
            <td>5 连 2× · 10 连 3× · 20 连 5×（3 秒内连续掉币）</td>
          </tr>
          <tr>
            <td>电子屏进度满 500</td>
            <td>+200 币</td>
          </tr>
          <tr>
            <td>礼盒进度满 300</td>
            <td>生成礼盒，推下 +150 币并记入图鉴</td>
          </tr>
          <tr>
            <td>能量</td>
            <td>每掉 5 枚 +1，上限 100</td>
          </tr>
          <tr>
            <td>震台</td>
            <td>耗 50 能量，冷却 20 秒</td>
          </tr>
          <tr>
            <td>召唤币塔</td>
            <td>耗 100 能量，冷却 60 秒，生成 12 枚金币塔</td>
          </tr>
          <tr>
            <td>等级</td>
            <td>每累计 1000 积分升 1 级</td>
          </tr>
          <tr>
            <td>免费补给</td>
            <td>余额为 0 时每 60 秒可领 100 币</td>
          </tr>
          <tr>
            <td>广告补给</td>
            <td>每 5 分钟可领 200 币（模拟占位，无真实广告）</td>
          </tr>
        </tbody>
      </table>
      <p className="modal-note">金币从左右边缘掉出不计分。存档保存在本机浏览器，刷新不丢失。</p>
    </Modal>
  );
}
