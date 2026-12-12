import {defineStore} from 'pinia'
import {folderAdd, folderDelete, folderList, folderRename} from '@/request/folder.js'

// 自定义文件夹。列表供侧栏、右键「移动到文件夹」和邮件视图共用，
// 任何写操作后都强制重新拉取，避免三个入口各自维护一份状态。
export const useFolderStore = defineStore('folder', {
    state: () => ({
        list: [],
        loaded: false
    }),
    getters: {
        nameOf: (state) => (folderId) => {
            const found = state.list.find(item => item.folderId === Number(folderId))
            return found ? found.name : ''
        }
    },
    actions: {
        async load(force = false) {
            if (this.loaded && !force) {
                return this.list
            }
            this.list = await folderList()
            this.loaded = true
            return this.list
        },
        async add(name) {
            const created = await folderAdd(name)
            await this.load(true)
            return created
        },
        async rename(folderId, name) {
            const updated = await folderRename(folderId, name)
            await this.load(true)
            return updated
        },
        async remove(folderId) {
            await folderDelete(folderId)
            await this.load(true)
        }
    }
})
