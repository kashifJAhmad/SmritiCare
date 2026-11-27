declare const window: {
  alert: (message?: string) => void;
  confirm: (message?: string) => boolean;
  addEventListener: (...args: any[]) => void;
  navigator: { onLine: boolean };
  fetch?: typeof fetch;
};
