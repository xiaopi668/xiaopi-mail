<template>
  <div class="nav-box">
    <div class="head-opt">
      <Icon class="icon" icon="ion:add-outline" width="22" height="22" :title="$t('newFolder')" @click="openDialog()"/>
      <Icon class="icon" icon="ion:reload" width="18" height="18" :title="$t('refresh')" @click="reload"/>
    </div>
    <el-scrollbar class="scrollbar">
      <div class="nav-group">
        <div
            v-for="item in visibleNav"
            :key="item.index"
            :class="['nav-item', { choose: route.meta.name === item.index }]"
            @click="go(item)"
        >
          <Icon :icon="item.icon" :width="item.size || 20" :height="item.size || 20"/>
          <span>{{ $t(item.label) }}</span>
        </div>
      </div>

      <div class="section-title">{{ $t('folders') }}</div>
      <div class="folder-list">
        <div v-if="!folderStore.list.length" class="empty">{{ $t('folderEmpty') }}</div>
        <div
            v-for="folder in folderStore.list"
            :key="folder.folderId"
            :class="['item', { choose: activeFolderId === folder.folderId }]"
            @click="openFolder(folder)"
        >
          <div class="name">
            <Icon icon="fluent:folder-16-regular" width="18" height="18"/>
            <span>{{ folder.name }}</span>
          </div>
          <div class="opt">
            <span v-if="folder.total" class="count">{{ folder.total }}</span>
            <el-dropdown trigger="click" @click.stop>
              <span class="more" @click.stop>•••</span>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item @click.stop="openDialog(folder)">{{ $t('rename') }}</el-dropdown-item>
                  <el-dropdown-item @click.stop="remove(folder)">{{ $t('deleteFolder') }}</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </div>
      </div>
    </el-scrollbar>

    <el-dialog v-model="dialog" append-to-body width="380px"
               :title="form.folderId ? $t('rename') : $t('newFolder')">
      <el-input v-model="form.name" maxlength="40" :placeholder="$t('folderNamePlaceholder')"
                @keyup.enter="submit"/>
      <template #footer>
        <el-button @click="dialog = false">{{ $t('cancel') }}</el-button>
        <el-button type="primary" @click="submit">{{ $t('save') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import {computed, onMounted, ref, watch} from "vue";
import {Icon} from "@iconify/vue";
import {useRoute} from "vue-router";
import {useFolderStore} from "@/store/folder.js";
import {useAccountStore} from "@/store/account.js";
import i18n from "@/i18n/index.js";
import router from "@/router/index.js";
import {hasPerm} from "@/perm/perm.js";

// 中列：邮件导航（收/发/草稿/星标）+ 当前邮箱的文件夹
const folderStore = useFolderStore();
const accountStore = useAccountStore();
const route = useRoute();

const navItems = [
  {index: 'email', label: 'inbox', icon: 'hugeicons:mailbox-01', name: 'email'},
  {index: 'send', label: 'sent', icon: 'cil:send', name: 'send', perm: 'email:send'},
  {index: 'draft', label: 'drafts', icon: 'ep:document', name: 'draft', size: 19, perm: 'email:send'},
  {index: 'star', label: 'starred', icon: 'solar:star-line-duotone', name: 'star'}
]

// 已发送/草稿箱需要 email:send 权限，没有就不显示（与侧栏原来的 v-perm 行为一致）
const visibleNav = computed(() => navItems.filter(item => !item.perm || hasPerm(item.perm)))

const dialog = ref(false);
const form = ref({folderId: 0, name: ''});
const activeFolderId = computed(() => Number(route.query.folderId) || 0);

function go(item) {
  router.push({name: item.name})
}

function reload() {
  folderStore.load(accountStore.currentAccountId, true).catch(() => {})
}

onMounted(reload)

watch(() => accountStore.currentAccountId, () => {
  reload()
})

function openFolder(folder) {
  router.push({name: 'email', query: {folderId: folder.folderId}})
}

function openDialog(folder) {
  form.value = {
    folderId: folder?.folderId || 0,
    name: folder?.name || ''
  }
  dialog.value = true
}

async function submit() {
  const name = form.value.name.trim().slice(0, 40)
  if (!name) {
    return
  }
  try {
    if (form.value.folderId) {
      await folderStore.rename(form.value.folderId, name)
    } else {
      await folderStore.add(name, accountStore.currentAccountId)
    }
    dialog.value = false
  } catch (e) {
    // 错误提示由 axios 拦截器统一处理
  }
}

async function remove(folder) {
  try {
    await ElMessageBox.confirm(i18n.global.t('deleteFolderHint'), i18n.global.t('deleteFolder'), {
      confirmButtonText: i18n.global.t('save'),
      cancelButtonText: i18n.global.t('cancel'),
      type: 'warning'
    })
  } catch (e) {
    return
  }
  try {
    await folderStore.remove(folder.folderId)
    if (activeFolderId.value === folder.folderId) {
      router.push({name: 'email'})
    }
  } catch (e) {
    // 交给拦截器
  }
}
</script>

<style lang="scss" scoped>
.nav-box {
  height: 100%;
  overflow: hidden;
  border-right: 1px solid var(--el-border-color);
  background-color: var(--el-bg-color);
  display: flex;
  flex-direction: column;
}

.head-opt {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 38px;
  padding-left: 12px;
  box-shadow: var(--header-actions-border);

  .icon {
    cursor: pointer;
    color: var(--el-text-color-regular);
  }
}

.nav-group {
  padding: 10px 10px 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  padding: 0 12px;
  margin-bottom: 2px;
  border-radius: 10px;
  font-size: 14px;
  cursor: pointer;

  &:hover {
    background-color: var(--el-fill-color-light);
  }

  &.choose {
    background-color: var(--el-fill-color);
    font-weight: 500;
  }
}

.section-title {
  padding: 14px 22px 6px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: .04em;
  color: var(--el-text-color-secondary);
}

.folder-list {
  padding: 0 10px 10px;
}

.empty {
  padding: 2px 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  margin-bottom: 6px;
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
  cursor: pointer;

  &:hover {
    background-color: var(--el-fill-color-light);
  }

  &.choose {
    background-color: var(--el-fill-color);
    border-color: var(--el-border-color);
  }

  .name {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font-size: 14px;

    span {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }

  .opt {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
  }

  .count {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .more {
    cursor: pointer;
    color: var(--el-text-color-secondary);
    opacity: 0;
    transition: opacity .16s ease;
  }

  &:hover .more {
    opacity: .7;
  }

  &:hover .more:hover {
    opacity: 1;
  }
}
</style>
