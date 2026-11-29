export type Market = {
  symbol: string;
  name: string;
};

export type Candle = {
  datetime: string;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type LiveMarket = Market & {
  price: number;
  changePct: number;
  candles: Candle[];
  updatedAt: string;
};

export const markets: Market[] = [
  { symbol: "EUR/USD", name: "Euro / US Dollar" },
  { symbol: "GBP/USD", name: "British Pound / US Dollar" },
  { symbol: "XAU/USD", name: "Gold / US Dollar" },
  { symbol: "USD/JPY", name: "US Dollar / Japanese Yen" },
];
