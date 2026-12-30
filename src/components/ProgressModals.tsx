import type { ReactNode } from 'react';
import type { SaveData } from '../store/save';
import { ACHIEVEMENTS, achievementExtra } from '../systems/achievements';
import { tasksForDate } from '../systems/tasks';
import { CHECKIN_REWARDS, previewCheckin, todayStr } from '../systems/checkin';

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

export function AchievementsModal({ save, onClose }: { save: SaveData; onClose: () => void }) {
  const extra = achievementExtra(save);
  const unlocked = save.achievements.length;
  return (
    <Modal title={`成就（${unlocked}/${ACHIEVEMENTS.length}）`} onClose={onClose}>
      <div className="ach-list">
        {ACHIEVEMENTS.map((def) => {
          const got = save.achievements.includes(def.id);
          const p = def.progress(save, extra);
          const pct = Math.min(100, Math.round((p.current / p.target) * 100));
          return (
            <div key={def.id} className={`ach-item ${got ? 'done' : ''}`}>
              <div className="ach-top">
                <span className="ach-name">
                  {got ? '🏆 ' : '🔒 '}
                  {def.name}
                </span>
                <span className="ach-reward">+{def.reward} 币{got ? ' · 已领取' : ''}</span>
              </div>
              <div className="ach-desc">{def.desc}</div>
              <div className="ach-track">
                <div className="ach-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="ach-progress">
                {p.current} / {p.target}
              </div>
            </div>
          );
        })}
      </div>
      <p className="modal-note">达成成就立即发放奖励金币，进度随存档保存。</p>
    </Modal>
  );
}

export function TasksModal({
  save,
  onClaim,
  onClose,
}: {
  save: SaveData;
  onClaim: (taskId: string) => void;
  onClose: () => void;
}) {
  const today = todayStr();
  const tasks = tasksForDate(today);
  const state = save.tasks.date === today ? save.tasks : { date: today, progress: {}, claimed: [] };
  return (
    <Modal title="每日任务" onClose={onClose}>
      <p className="modal-note" style={{ marginTop: 0 }}>
        每天 0 点刷新 3 个任务，完成可领取金币奖励。
      </p>
      <div className="ach-list">
        {tasks.map((task) => {
          const current = state.progress[task.id] ?? 0;
          const done = current >= task.target;
          const claimed = state.claimed.includes(task.id);
          const pct = Math.min(100, Math.round((current / task.target) * 100));
          return (
            <div key={task.id} className={`ach-item ${claimed ? 'done' : ''}`}>
              <div className="ach-top">
                <span className="ach-name">{task.name}</span>
                <span className="ach-reward">+{task.reward} 币</span>
              </div>
              <div className="ach-desc">{task.desc}</div>
              <div className="ach-track">
                <div className="ach-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="ach-progress">
                {current} / {task.target}
                {done && !claimed && (
                  <button className="claim-btn" onClick={() => onClaim(task.id)}>
                    领取
                  </button>
                )}
                {claimed && <span className="claimed-tag">已领取</span>}
                {done && !claimed && <span className="claimed-tag hot">可领取</span>}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

export function CheckinModal({
  save,
  onClaim,
  onClose,
}: {
  save: SaveData;
  onClaim: () => void;
  onClose: () => void;
}) {
  const today = todayStr();
  const preview = previewCheckin(save.lastSignInDate, save.signInStreak, today);
  return (
    <Modal title="每日签到" onClose={onClose}>
      <div className="checkin-grid">
        {CHECKIN_REWARDS.map((reward, i) => {
          const day = i + 1;
          const isToday = !preview.alreadySigned && preview.day === day;
          const passed = preview.alreadySigned
            ? day <= Math.min(Math.max(save.signInStreak, 1), 7)
            : day < preview.day;
          return (
            <div key={day} className={`checkin-day ${isToday ? 'today' : ''} ${passed ? 'passed' : ''}`}>
              <div className="checkin-day-num">第 {day} 天</div>
              <div className="checkin-reward">+{reward} 币</div>
              {day === 7 && <div className="checkin-special">🎖 七日金币</div>}
              {isToday && <div className="checkin-today-tag">今日</div>}
              {passed && <div className="checkin-today-tag">✓</div>}
            </div>
          );
        })}
      </div>
      <p className="modal-note">
        {preview.alreadySigned
          ? `今日已签到，连续签到 ${save.signInStreak} 天，明天再来。`
          : preview.streakBroken && save.signInStreak > 0
            ? `上次签到已中断，今日签到重新从第 1 天开始，可领 +${preview.reward} 币。`
            : `今日签到是连续第 ${preview.day} 天，可领 +${preview.reward} 币${
                preview.isDay7 ? '，并获得特殊金币「七日金币」图鉴' : ''
              }。`}
      </p>
      <button className="claim-btn big" disabled={preview.alreadySigned} onClick={onClaim}>
        {preview.alreadySigned ? '今日已签到' : `签到领 +${preview.reward} 币`}
      </button>
    </Modal>
  );
}
