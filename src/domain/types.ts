export type Status = "novo" | "preparando" | "pronto" | "entregue" | "cancelado";
export type Fulfillment = "retirada" | "entrega";
export type Payment = "pix" | "dinheiro" | "cartao";

export interface Product {
  id: string;
  name: string;
  category: string;
  description?: string;
  priceCents: number;
  /** null = o lojista não controla estoque deste produto */
  stock: number | null;
  active: boolean;
  image?: Blob;
  createdAt: number;
}

export interface OrderItem {
  productId: string;
  name: string; // cópia do nome no momento da venda
  priceCents: number; // cópia do preço no momento da venda
  qty: number;
}

export interface Order {
  id: string;
  number: number;
  customerName: string;
  customerPhone?: string;
  items: OrderItem[];
  fulfillment: Fulfillment;
  address?: string;
  deliveryFeeCents: number;
  payment: Payment;
  changeForCents?: number;
  notes?: string;
  status: Status;
  history: { status: Status; at: number }[];
  createdAt: number;
}

export interface Settings {
  storeName: string;
  whatsapp: string;
  deliveryFeeCents: number;
  pixKey?: string;
  address?: string;
}

export const DEFAULT_SETTINGS: Settings = {
  storeName: "Minha Loja",
  whatsapp: "",
  deliveryFeeCents: 0,
};
