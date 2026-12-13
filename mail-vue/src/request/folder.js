import http from '@/axios/index.js';

// 文件夹挂在单个邮箱（account）下：列表与新建都必须带 accountId。
export function folderList(accountId) {
    return http.get('/folder/list', {params: {accountId}})
}

export function folderAdd(name, accountId) {
    return http.post('/folder/add', {name, accountId})
}

export function folderRename(folderId, name) {
    return http.put('/folder/rename', {folderId, name})
}

export function folderDelete(folderId) {
    return http.delete('/folder/delete', {params: {folderId}})
}
