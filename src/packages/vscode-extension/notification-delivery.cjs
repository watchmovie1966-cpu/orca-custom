function createNotificationDelivery() {
  const deliveries = new Map()

  return async (environmentId, value, dispatch) => {
    const producerId = value.attentionKey ?? value.notificationId
    const key = JSON.stringify([
      environmentId,
      value.executionHost ?? null,
      value.source,
      producerId ?? [value.target, value.title, value.body]
    ])
    const now = Date.now()
    for (const [id, delivery] of deliveries) {
      if (delivery.expires <= now) {
        deliveries.delete(id)
      }
    }
    if (deliveries.has(key)) {
      return { delivered: false, reason: 'cooldown' }
    }
    // Reserve before dispatch awaits native work so concurrent Webviews share one delivery.
    const delivery = { expires: Infinity }
    deliveries.set(key, delivery)
    try {
      const result = await dispatch()
      if (result.delivered) {
        delivery.expires = Date.now() + (producerId ? 300_000 : 1_000)
      } else {
        deliveries.delete(key)
      }
      return result
    } catch (error) {
      deliveries.delete(key)
      throw error
    }
  }
}

module.exports = { createNotificationDelivery }
