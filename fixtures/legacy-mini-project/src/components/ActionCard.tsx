import React from 'react';

export interface ActionCardProps {
  /** 卡片主标题 */
  title: string;
  /** 右侧金额或状态文案 */
  rightMetric?: string;
  /** 状态色枚举 */
  status?: 'normal' | 'overdue' | 'paid';
  children?: React.ReactNode;
}

export const ActionCard: React.FC<ActionCardProps> = ({
  title,
  rightMetric,
  status = 'normal',
  children,
}) => {
  return (
    <div className={`legacy-action-card status-${status}`}>
      <div className="card-header">
        <span className="card-title">{title}</span>
        {rightMetric ? <strong className="card-metric">{rightMetric}</strong> : null}
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
};
