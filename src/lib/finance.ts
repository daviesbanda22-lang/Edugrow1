export function formatZMW(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return `K${num.toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPaymentMethod(method: string): string {
  const map: Record<string, string> = {
    cash: 'Cash',
    bank_transfer: 'Bank Transfer',
    mobile_money: 'Mobile Money',
    cheque: 'Cheque',
    other: 'Other',
  };
  return map[method] ?? method;
}

export const CHARGE_STATUS_COLOR: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'default'> = {
  pending: 'warning',
  partial: 'info',
  paid: 'success',
  waived: 'default',
};

export const PAYMENT_STATUS_COLOR: Record<string, 'success' | 'warning' | 'danger' | 'info'> = {
  pending: 'warning',
  confirmed: 'success',
  cancelled: 'danger',
};
