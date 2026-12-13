import {defineStore} from 'pinia'
import {folderAdd, folderDelete, folderList, folderRename} from '@/request/folder.js'

// 自定义文件夹：挂在单个邮箱下，所以缓存要按 accountId 区分。
// 侧栏、右键「移动到文件夹」和邮件视图共用这份列表，写操作后强制重拉。
export const useFolderStore = defineStore('folder', {
    state: () => ({
        list: [],
        loadedAccountId: 0
    }),
    getters: {
        nameOf: (state) => (folderId) => {
            const found = state.list.find(item => item.folderId === Number(folderId))
            return found ? found.name : ''
        }
    },
    actions: {
        async load(accountId, force = false) {
            const id = Number(accountId) || 0
            if (!force && this.loadedAccountId === id) {
                return this.list
            }
            this.list = id > 0 ? await folderList(id) : []
            this.loadedAccountId = id
            return this.list
        },
        async add(name, accountId) {
            const created = await folderAdd(name, accountId)
            await this.load(accountId, true)
            return created
        },
        async rename(folderId, name) {
            const updated = await folderRename(folderId, name)
            await this.load(this.loadedAccountId, true)
            return updated
        },
        async remove(folderId) {
            await folderDelete(folderId)
            await this.load(this.loadedAccountId, true)
        }
    }
})
