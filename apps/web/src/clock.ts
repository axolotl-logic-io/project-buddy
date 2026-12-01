type Clock = () => Date;

function systemNow(): Date {
  return new Date();
}

function systemNowMs(): number {
  return Date.now();
}

export type { Clock };
export { systemNow, systemNowMs };
