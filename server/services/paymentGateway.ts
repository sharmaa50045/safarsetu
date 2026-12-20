import crypto from 'crypto';
import type { PaymentMethod, PaymentStatus } from '../../src/types/booking.ts';

export interface InitiateOrderInput {
  bookingId: string;
  amountPaise: number;
  currency: string;
  method: PaymentMethod;
  idempotencyKey: string;
}

export interface InitiateOrderResult {
  gateway: string;
  gatewayOrderId: string;
  signature: string;
  amountPaise: number;
}

export interface VerifyOrderInput {
  gatewayOrderId: string;
  bookingId: string;
  signature?: string;
  simulateOutcome?: 'success' | 'failure' | 'pending';
}

export interface VerifyOrderResult {
  status: PaymentStatus;
  reference: string;
  message: string;
}

export interface PaymentGatewayAdapter {
  readonly name: string;
  initiateOrder(input: InitiateOrderInput): Promise<InitiateOrderResult>;
  verifyPayment(input: VerifyOrderInput): Promise<VerifyOrderResult>;
}

const RUNTIME_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || crypto.randomBytes(32).toString('hex');

function computeOrderSignature(orderId: string, bookingId: string, amountPaise: number): string {
  return crypto
    .createHmac('sha256', RUNTIME_SECRET)
    .update(`${orderId}|${bookingId}|${amountPaise}`)
    .digest('hex');
}

export class MockPaymentGateway implements PaymentGatewayAdapter {
  readonly name = 'mock-gateway';

  async initiateOrder(input: InitiateOrderInput): Promise<InitiateOrderResult> {
    const hash = crypto
      .createHash('sha256')
      .update(`${input.bookingId}:${input.idempotencyKey}`)
      .digest('hex')
      .slice(0, 12)
      .toUpperCase();
    const gatewayOrderId = `order_mock_${hash}`;
    const signature = computeOrderSignature(gatewayOrderId, input.bookingId, input.amountPaise);
    return {
      gateway: this.name,
      gatewayOrderId,
      signature,
      amountPaise: input.amountPaise,
    };
  }

  async verifyPayment(input: VerifyOrderInput): Promise<VerifyOrderResult> {
    const outcome = input.simulateOutcome || 'success';
    const refSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
    if (outcome === 'failure') {
      return {
        status: 'FAILED',
        reference: `PAY-FAIL-${refSuffix}`,
        message: 'Payment was declined by the issuing bank (simulated test failure).',
      };
    }
    if (outcome === 'pending') {
      return {
        status: 'PENDING',
        reference: `PAY-PEND-${refSuffix}`,
        message: 'Awaiting bank confirmation. Your booking remains held until confirmed.',
      };
    }
    return {
      status: 'SUCCEEDED',
      reference: `PAY-${refSuffix}`,
      message: 'Payment verified successfully.',
    };
  }
}

export function getPaymentGateway(): PaymentGatewayAdapter {
  // To plug in Razorpay or Cashfree:
  // 1. Implement PaymentGatewayAdapter using RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET from process.env
  // 2. Return that adapter when process.env.PAYMENT_GATEWAY === 'razorpay' | 'cashfree'
  return new MockPaymentGateway();
}
