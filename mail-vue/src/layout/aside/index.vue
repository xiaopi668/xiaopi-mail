<template>
  <el-scrollbar class="scroll">
    <div>
      <div class="title" :class="{ 'title-display': titleUsesDisplayFont }">
        <img class="logo" :src="logoUrl" alt="" />
        <div>{{settingStore.settings.title}}</div>
      </div>
      <button v-perm="'email:send'" class="compose-bar" type="button" @click="openCompose">
        <Icon icon="hugeicons:quill-write-01" width="22" height="22" />
        <span>{{ $t('compose') }}</span>
      </button>
      <el-menu :collapse="false" text-color="#fff" active-text-color="#fff" style="margin-top: 6px">
        <el-menu-item @click="router.push({name: 'email'})" index="email"
                      :class="route.meta.name === 'email' ? 'choose-item' : ''">
          <Icon icon="hugeicons:mailbox-01" width="20" height="20" />
          <span class="menu-name" style="margin-left: 16px">{{$t('inbox')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'send'})" index="send" v-perm="'email:send'"
                      :class="route.meta.name === 'send' ? 'choose-item' : ''">
          <Icon icon="cil:send" width="20" height="20" />
          <span class="menu-name" style="margin-left: 16px">{{$t('sent')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'draft'})" index="draft" v-perm="'email:send'"
                      :class="route.meta.name === 'draft' ? 'choose-item' : ''">
          <Icon icon="ep:document" width="19" height="19" />
          <span class="menu-name" style="margin-left: 17px">{{$t('drafts')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'star'})" index="star"
                      :class="route.meta.name === 'star' ? 'choose-item' : ''">
          <Icon icon="solar:star-line-duotone" width="20" height="20" />
          <span class="menu-name" style="margin-left: 16px">{{$t('starred')}}</span>
        </el-menu-item>
        <div class="folder-title">
          <span>{{ $t('folders') }}</span>
          <Icon class="folder-add" icon="ion:add-outline" width="16" height="16" @click="openFolderDialog()"/>
        </div>
        <div v-if="!folderStore.list.length" class="folder-empty">{{ $t('folderEmpty') }}</div>
        <el-menu-item
            v-for="folder in folderStore.list"
            :key="folder.folderId"
            :index="'folder-' + folder.folderId"
            :class="activeFolderId === folder.folderId ? 'choose-item' : ''"
            @click="openFolder(folder)"
        >
          <Icon icon="fluent:folder-16-regular" width="20" height="20"/>
          <span class="menu-name" style="margin-left: 16px">{{ folder.name }}</span>
          <span class="folder-count" v-if="folder.total">{{ folder.total }}</span>
          <el-dropdown trigger="click" @click.stop>
            <span class="folder-more" @click.stop>•••</span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click.stop="openFolderDialog(folder)">{{ $t('rename') }}</el-dropdown-item>
                <el-dropdown-item @click.stop="removeFolder(folder)">{{ $t('deleteFolder') }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'setting'})" index="setting"
                      :class="route.meta.name === 'setting' ? 'choose-item' : ''">
          <Icon icon="fluent:settings-48-regular" width="20" height="20" />
          <span class="menu-name" style="margin-left: 16px">{{$t('settings')}}</span>
        </el-menu-item>
        <div class="manage-title" v-perm="['all-email:query','user:query','role:query','setting:query','analysis:query','reg-key:query']">
          <div>{{$t('manage')}}</div>
        </div>
        <el-menu-item @click="router.push({name: 'analysis'})" index="analysis" v-perm="'analysis:query'"
                      :class="route.meta.name === 'analysis' ? 'choose-item' : ''">
          <Icon icon="fluent:data-pie-20-regular" width="24" height="24" />
          <span class="menu-name" style="margin-left: 13px">{{$t('analytics')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'user'})" index="setting" v-perm="'user:query'"
                      :class="route.meta.name === 'user' ? 'choose-item' : ''">
          <Icon icon="si:user-alt-2-line" width="20" height="20" />
          <span class="menu-name" style="margin-left: 16px">{{$t('allUsers')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'all-email'})" index="all-email" v-perm="'all-email:query'"
                      :class="route.meta.name === 'all-email' ? 'choose-item' : ''">
          <Icon icon="fluent:mail-list-28-regular" width="22" height="22" />
          <span class="menu-name" style="margin-left: 15px">{{$t('allMail')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'role'})" index="setting" v-perm="'role:query'"
                      :class="route.meta.name === 'role' ? 'choose-item' : ''">
          <Icon icon="fluent:lock-closed-16-regular" width="22" height="22" />
          <span class="menu-name" style="margin-left: 15px">{{$t('permissions')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'reg-key'})" index="reg-key" v-perm="'reg-key:query'"
                      :class="route.meta.name === 'reg-key' ? 'choose-item' : ''">
          <Icon icon="fluent:fingerprint-20-filled" width="22" height="22" />
          <span class="menu-name" style="margin-left: 15px">{{$t('inviteCode')}}</span>
        </el-menu-item>
        <el-menu-item @click="router.push({name: 'sys-setting'})" index="sys-setting" v-perm="'setting:query'"
                      :class="route.meta.name === 'sys-setting' ? 'choose-item' : ''">
          <Icon icon="eos-icons:system-ok-outlined" width="18" height="18" style="margin-left: 2px" />
          <span class="menu-name" style="margin-left: 17px">{{$t('SystemSettings')}}</span>
        </el-menu-item>
      </el-menu>
    </div>
    <el-dialog v-model="folderDialog" append-to-body width="380px"
               :title="folderForm.folderId ? $t('rename') : $t('newFolder')">
      <el-input v-model="folderForm.name" maxlength="40" :placeholder="$t('folderNamePlaceholder')"
                @keyup.enter="submitFolder"/>
      <template #footer>
        <el-button @click="folderDialog = false">{{ $t('cancel') }}</el-button>
        <el-button type="primary" @click="submitFolder">{{ $t('save') }}</el-button>
      </template>
    </el-dialog>
  </el-scrollbar>
</template>

<script setup>
import router from "@/router/index.js";
import {computed, onMounted, ref, watch} from "vue";
import { useRoute } from "vue-router";
import {useFolderStore} from "@/store/folder.js";
import {useAccountStore} from "@/store/account.js";
import i18n from "@/i18n/index.js";
import {Icon} from "@iconify/vue";
import {useSettingStore} from "@/store/setting.js";
import {useUiStore} from "@/store/ui.js";

const settingStore = useSettingStore();
const folderStore = useFolderStore();
const accountStore = useAccountStore();
const folderDialog = ref(false);
const folderForm = ref({folderId: 0, name: ''});
const activeFolderId = computed(() => Number(route.query.folderId) || 0);

onMounted(() => {
  folderStore.load(accountStore.currentAccountId).catch(() => {})
})

// 切换邮箱时文件夹列表整体换掉：文件夹属于邮箱，不跟着用户走
watch(() => accountStore.currentAccountId, (id) => {
  folderStore.load(id, true).catch(() => {})
})

function openFolder(folder) {
  router.push({name: 'email', query: {folderId: folder.folderId}})
}

function openFolderDialog(folder) {
  folderForm.value = {
    folderId: folder?.folderId || 0,
    name: folder?.name || ''
  }
  folderDialog.value = true
}

async function submitFolder() {
  const name = folderForm.value.name.trim().slice(0, 40)
  if (!name) {
    return
  }
  try {
    if (folderForm.value.folderId) {
      await folderStore.rename(folderForm.value.folderId, name)
    } else {
      await folderStore.add(name, accountStore.currentAccountId)
    }
    folderDialog.value = false
  } catch (e) {
    // 错误提示由 axios 拦截器统一处理
  }
}

async function removeFolder(folder) {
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
const uiStore = useUiStore();
const route = useRoute();
const logoUrl = `${import.meta.env.BASE_URL}mail.png`
const titleUsesDisplayFont = computed(() => !/\p{Script=Han}/u.test(settingStore.settings.title || ''))

function openCompose() {
  uiStore.writerRef.open()
}

</script>

<style lang="scss" scoped>

@font-face {
  font-family: "BAHAMASB";
  src: url("/fonts/BAHAMASB.woff") format("woff");
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}

.title {
  margin: 10px 6px;
  height: 45px;
  border-radius: 6px;
  display: flex;
  position: relative;
  font-size: 18px;
  font-weight: 600;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  color: #ffffff;
  transition: all 0.3s ease;
  max-width: 240px;
  padding: 0 10px;
  > div {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    max-width: calc(240px - 20px - 32px - 5px);
  }

  .logo {
    width: 36px;
    height: 36px;
    flex-shrink: 0;
    object-fit: contain;
  }

  .user-right-icon {
    align-self: center;
    position: absolute;
    font-size: 12px;
    right: 8px;
    color: #ffffff;
  }

}

.title.title-display {
  font-family: "BAHAMASB", Inter, "Helvetica Neue", Helvetica, sans-serif;
  font-size: 22px;
  font-weight: normal;
}

.compose-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: calc(100% - 24px);
  height: 42px;
  margin-right: 12px;
  margin-left: 12px;
  margin-bottom: 15px;
  border: 0;
  border-radius: 8px;
  background: #1890ff;
  color: #ffffff;
  font-family: inherit;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background: #1064c0;
  }

  @media (max-width: 767px) {
    display: none;
  }
}

.manage-title {
  margin-top: 12px;
  padding-left: 20px;
  color: #fff;
}

.el-menu-item {
  margin: 3px 12px !important;
  border-radius: 6px;
  height: 36px;
  padding: 10px !important;
}

.choose-item {
  font-weight: 400;
  background: var(--aside-menu-active-background) !important;
  backdrop-filter: blur(4px);
}

@media (hover: hover) {
  .el-menu-item:hover {
    background: rgba(255, 255, 255, 0.08) !important;
  }
}

.menu-name {
  user-select: none;
}


:deep(.el-scrollbar__wrap--hidden-default ) {
  background: var(--aside-backgound) !important;
}

:deep(.el-menu-item) {
  background: var(--aside-backgound);
}

:deep(.el-menu) {
  background: var(--aside-backgound);
}

.el-menu {
  border-right: 0;
  width: 260px;
}

:deep(.el-divider__text) {
  background: var(--aside-backgound);
  color: #FFFFFF;
}

.scroll {

}

.folder-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px 4px 22px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: rgba(255, 255, 255, 0.45);
}

.folder-add {
  cursor: pointer;
  opacity: 0.6;
}

.folder-add:hover {
  opacity: 1;
}

.folder-empty {
  padding: 4px 22px 8px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.3);
}

.folder-count {
  margin-left: auto;
  margin-right: 6px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.35);
}

.folder-more {
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.16s ease;
}

.el-menu-item:hover .folder-more {
  opacity: 0.6;
}

.el-menu-item:hover .folder-more:hover {
  opacity: 1;
}
</style>
