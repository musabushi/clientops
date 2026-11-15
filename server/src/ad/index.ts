import { store } from '../lib/store.js'
import type { AdComputer, AdGroup, AdMember, AdOu, AdOverview, AdUser } from '../types.js'
import * as demo from './demo.js'
import * as live from './live.js'

export { AdUnavailableError } from './live.js'

function isDemo(): boolean {
  return store.data.settings.mode === 'demo'
}

export async function adOverview(): Promise<AdOverview> {
  return isDemo() ? demo.adOverview() : live.overview()
}

export async function adUsers(query = ''): Promise<AdUser[]> {
  return isDemo() ? demo.adUsers(query) : live.listUsers(query)
}

export async function adGroups(query = ''): Promise<AdGroup[]> {
  return isDemo() ? demo.adGroups(query) : live.listGroups(query)
}

export async function adGroupDetail(sam: string): Promise<{ group: AdGroup; members: AdMember[] } | null> {
  return isDemo() ? demo.adGroupDetail(sam) : live.groupDetail(sam)
}

export async function adAddMember(sam: string, member: string): Promise<{ group: AdGroup; members: AdMember[] }> {
  return isDemo() ? demo.addAdMember(sam, member) : live.addMember(sam, member)
}

export async function adRemoveMember(sam: string, member: string): Promise<{ group: AdGroup; members: AdMember[] }> {
  return isDemo() ? demo.removeAdMember(sam, member) : live.removeMember(sam, member)
}

export async function adComputers(query = ''): Promise<AdComputer[]> {
  return isDemo() ? demo.adComputers(query) : live.listComputers(query)
}

export async function adOus(): Promise<AdOu[]> {
  return isDemo() ? demo.adOus() : live.listOus()
}
