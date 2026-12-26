import React from 'react';
import { ActionCard } from '../components/ActionCard';

export function OrderPage() {
  return (
    <main className="order-page">
      <ActionCard title="优选分期消费账单" rightMetric="¥ 1,280.00" status="normal">
        <p>最后还款日：每月 20 日</p>
      </ActionCard>
      <ActionCard title="历史已结清账单" rightMetric="¥ 0.00" status="paid" />
    </main>
  );
}
