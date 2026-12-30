import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { getProxiesV2 } from '../src/api/proxy'
import Proxies from '../src/views/Proxies.vue'
import ServerOverview from '../src/views/ServerOverview.vue'

vi.mock('../src/api/server', () => ({
  getServerInfo: async () => ({
    config: {},
    status: {
      proxyTypeCount: { udp: 1 },
      clientCounts: 1,
      curConns: 0,
      totalTrafficIn: 0,
      totalTrafficOut: 0,
    },
  }),
}))
vi.mock('../src/api/proxy', () => ({
  getProxiesV2: vi.fn(async () => ({
    page: 1,
    pageSize: 10,
    total: 0,
    items: [],
  })),
}))

async function openDashboard(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: ServerOverview },
      { path: '/proxies/:type?', name: 'Proxies', component: Proxies },
    ],
  })
  await router.push(path)
  const wrapper = mount(RouterView, {
    global: { plugins: [router], directives: { loading: {} } },
  })
  await flushPromises()
  return { router, wrapper }
}

describe('Proxy list navigation', () => {
  it('opens all types from the combined proxy count', async () => {
    const { wrapper } = await openDashboard('/')
    const card = wrapper
      .findAll('.stat-card')
      .find((c) => c.text().includes('Proxies'))!
    expect(card.get('.stat-value').text()).toBe('1')
    await card.trigger('click')
    await flushPromises()

    expect(wrapper.get('.type-tab.active').text()).toBe('All')
    expect(getProxiesV2).toHaveBeenCalledWith(
      expect.objectContaining({ type: undefined }),
    )
  })

  it('follows the list route on sidebar navigation and back', async () => {
    const { router, wrapper } = await openDashboard('/proxies/tcp')
    expect(wrapper.get('.type-tab.active').text()).toBe('TCP')

    await router.push('/proxies')
    await flushPromises()
    expect(wrapper.get('.type-tab.active').text()).toBe('All')

    router.back()
    await flushPromises()
    expect(wrapper.get('.type-tab.active').text()).toBe('TCP')
    expect(
      vi.mocked(getProxiesV2).mock.calls.map(([params]) => params?.type),
    ).toEqual(['tcp', undefined, 'tcp'])
  })

  it('preserves the query and only fetches once per tab change', async () => {
    const { router, wrapper } = await openDashboard('/proxies?view=list')
    await wrapper
      .findAll('.type-tab')
      .find((tab) => tab.text() === 'UDP')!
      .trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/proxies/udp?view=list')
    expect(getProxiesV2).toHaveBeenCalledTimes(2)
    expect(getProxiesV2).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, type: 'udp' }),
    )
  })
})
