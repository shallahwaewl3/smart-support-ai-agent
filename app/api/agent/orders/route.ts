import { store, type Order } from '@/lib/store';
import {
    checkRateLimit,
    getClientIdentifier,
    getRateLimitConfig,
    getSessionIdFromRequest,
} from '@/lib/rate-limit';

export async function POST(req: Request) {
    const sessionId = getSessionIdFromRequest(req);
    const cfg = getRateLimitConfig();
    const rl = checkRateLimit({
        key: `orders:${getClientIdentifier(req, sessionId)}`,
        limit: cfg.policyPerHour,
        windowMs: cfg.windowMs,
    });

    if (!rl.allowed) {
        return Response.json(
            { error: 'Too many order modifications. Please wait a few minutes.' },
            { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
        );
    }

    const body = (await req.json()) as {
        id?: string;
        customerName?: string;
        item?: string;
        statusEn?: Order['statusEn'];
        estimatedDelivery?: string;
    };

    if (!body.customerName?.trim() || !body.item?.trim()) {
        return Response.json(
            { error: 'Customer name and product item are required.' },
            { status: 400 }
        );
    }

    const created = await store.addOrder(
        {
            id: body.id,
            customerName: body.customerName,
            item: body.item,
            statusEn: body.statusEn || 'Processing',
            estimatedDelivery: body.estimatedDelivery || '',
        },
        sessionId
    );

    const orders = await store.getOrders(sessionId);
    return Response.json({ success: true, order: created, orders });
}

export async function DELETE(req: Request) {
    const sessionId = getSessionIdFromRequest(req);
    const url = new URL(req.url);
    const orderId = url.searchParams.get('id');

    if (!orderId) {
        return Response.json({ error: 'Order ID is required.' }, { status: 400 });
    }

    const deleted = await store.deleteOrder(orderId, sessionId);
    const orders = await store.getOrders(sessionId);
    return Response.json({ success: deleted, orders });
}
