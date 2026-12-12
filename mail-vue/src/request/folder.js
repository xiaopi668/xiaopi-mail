import http from '@/axios/index.js';

export function folderList() {
    return http.get('/folder/list')
}

export function folderAdd(name) {
    return http.post('/folder/add', {name})
}

export function folderRename(folderId, name) {
    return http.put('/folder/rename', {folderId, name})
}

export function folderDelete(folderId) {
    return http.delete('/folder/delete', {params: {folderId}})
}
