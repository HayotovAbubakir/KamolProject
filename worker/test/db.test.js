import assert from 'node:assert/strict'
import test from 'node:test'
import { fulfillPaidOrder } from '../src/db.js'

test('direct Telegram fulfillment preserves unrelated cart items', async () => {
  const projectRows = new Map([
    ['project-bought', { id: 'project-bought', name: 'Bought', price: 10, tone: 'teal' }],
    ['project-saved', { id: 'project-saved', name: 'Saved', price: 20, tone: 'blue' }],
  ])
  const state = {
    order: {
      id: 'ord-direct',
      user_id: 'user-1',
      status: 'awaiting_telegram',
      payload: JSON.stringify({ directProjectId: 'project-bought' }),
    },
    items: [{ item_id: 'project-bought', name: 'Bought', price: 10, quantity: 1 }],
    cart: ['project-bought', 'project-saved'].map((id) => ({
      user_id: 'user-1',
      item_id: id,
      project_id: id,
      project_name: projectRows.get(id).name,
      project_price: projectRows.get(id).price,
      project_tone: projectRows.get(id).tone,
    })),
    purchases: [],
  }

  const env = {
    DB: {
      prepare(sql) {
        const query = sql.replace(/\s+/g, ' ').trim().toLowerCase()
        return {
          bind(...args) {
            return {
              async first() {
                if (query.startsWith('select * from orders where id =')) return state.order
                if (query.startsWith('select id from projects where id =')) {
                  return projectRows.has(args[0]) ? { id: args[0] } : null
                }
                if (query.startsWith('select id, name, price, tone, cover_image_key from projects')) {
                  return projectRows.get(args[0]) || null
                }
                throw new Error(`Unexpected first query: ${query}`)
              },
              async all() {
                if (query.startsWith('select item_id, name, price, quantity from order_items')) {
                  return { results: state.items }
                }
                if (query.startsWith('select c.item_id, c.name, c.price, c.quantity')) {
                  return { results: state.cart }
                }
                throw new Error(`Unexpected all query: ${query}`)
              },
              async run() {
                if (query.startsWith('insert or ignore into purchases')) {
                  state.purchases.push({ projectId: args[2], orderId: args[3] })
                } else if (query.startsWith('delete from cart_items where user_id = ? and item_id = ?')) {
                  state.cart = state.cart.filter((item) => item.item_id !== args[1])
                } else if (query.startsWith('delete from cart_items where user_id = ?')) {
                  state.cart = []
                } else if (query.startsWith('insert into cart_items')) {
                  state.cart.push({
                    user_id: args[0],
                    item_id: args[1],
                    project_id: args[1],
                    project_name: args[2],
                    project_price: args[3],
                    project_tone: args[5],
                  })
                } else if (query.startsWith("update orders set status = 'paid'")) {
                  state.order.status = 'paid'
                } else if (query.startsWith('insert into notifications')) {
                  return { meta: { changes: 1 } }
                } else if (query.startsWith('delete from notifications')) {
                  return { meta: { changes: 0 } }
                } else {
                  throw new Error(`Unexpected run query: ${query}`)
                }
                return { meta: { changes: 1 } }
              },
            }
          },
        }
      },
    },
  }

  const result = await fulfillPaidOrder(env, 'ord-direct')

  assert.deepEqual(result, { ok: true })
  assert.equal(state.order.status, 'paid')
  assert.deepEqual(state.purchases, [{ projectId: 'project-bought', orderId: 'ord-direct' }])
  assert.deepEqual(state.cart.map((item) => item.item_id), ['project-saved'])
})
