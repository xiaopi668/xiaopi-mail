<template>
  <div class="main-box" :class="{ 'no-nav': !showMailNav }">
    <mail-nav class="nav-col" />
    <el-drawer v-model="uiStore.mailboxPanelShow" direction="ltr" size="340px" :with-header="false" append-to-body>
      <account v-if="uiStore.mailboxPanelShow" />
    </el-drawer>
    <router-view class="main-view" v-slot="{ Component,route }">
      <keep-alive :include="['email','all-email','send','sys-setting','star','user','role','analysis','reg-key','draft']">
        <component :is="Component" :key="route.name"/>
      </keep-alive>
    </router-view>
  </div>
</template>
<script setup>
import account from '@/layout/account/index.vue'
import mailNav from '@/layout/mail-nav/index.vue'
import {useUiStore} from "@/store/ui.js";
import {useSettingStore} from "@/store/setting.js";
import {computed, onBeforeUnmount, onMounted, watch} from "vue";
import { useRoute } from 'vue-router'
import { hasPerm } from "@/perm/perm.js"

const settingStore = useSettingStore()
const uiStore = useUiStore();
const route = useRoute()

// 中列是「邮件导航 + 当前邮箱的文件夹」，只在邮件相关页面出现；
// 管理后台（全部邮件 / 用户 / 权限 / 分析 / 邀请码 / 系统设置）与个人设置整列让出去，
// 否则那些页面左侧会挂着一条点不动的收件箱列表。
const MAIL_VIEWS = ['email', 'send', 'draft', 'star', 'content']
const showMailNav = computed(() => MAIL_VIEWS.includes(route.meta.name))

let elNotification = null

watch(() => uiStore.changeNotice, () => {

  const settings = settingStore.settings

  let data = {
    notice: settings.notice,
    noticeWidth: settings.noticeWidth,
    noticeTitle: settings.noticeTitle,
    noticeContent: settings.noticeContent,
    noticeType: settings.noticeType,
    noticeDuration: settings.noticeDuration,
    noticePosition: settings.noticePosition,
    noticeOffset: settings.noticeOffset
  }

  showNotice(data)
})

watch(() => uiStore.changePreview, () => {
  showNotice(uiStore.previewData)
})

function showNotice(data) {

  if (data.notice === 1) {
    return;
  }

  if (elNotification) {
    elNotification.close()
  }

  const style = document.createElement('style');
  style.innerHTML = `
  .custom-notice.el-notification {
    --el-notification-width: min(${data.noticeWidth}px,calc(100% - 30px)) !important;
  }
  `;

  document.head.appendChild(style);

  elNotification = ElNotification({
    title: data.noticeTitle,
    message: `<div style="width: 100%;height: 100%;">${data.noticeContent}</div>`,
    type: data.noticeType === 'none' ? '' : data.noticeType,
    duration: data.noticeDuration,
    position: data.noticePosition,
    offset: data.noticeOffset,
    dangerouslyUseHTMLString: true,
    customClass: 'custom-notice'
  })
}


</script>
<style lang="scss" scoped>

.block-show {
  position: fixed;
  @media (max-width: 767px) {
    position: absolute;
    right: 0;
    border: 0;
    height: 100%;
    width: 100%;
    background: #000000;
    opacity: 0.6;
    z-index: 10;
    transition: all 300ms;
  }
}

.block-hide {
  position: fixed;
  pointer-events: none;
  transition: all 300ms;
}

.show {
  transition: all 100ms;
  @media (max-width: 767px) {
    position: fixed;
    z-index: 100;
    width: 260px;
  }
}

.hide {
  transition: all 100ms;
  position: fixed;
  transform: translateX(-100%);
  opacity: 0;
  @media (max-width: 1024px) {
    width: 260px;
    z-index: 100;
  }
}


/* 中列固定给文件夹面板；窄屏收起，避免和侧栏抢空间 */
.main-box {
  display: grid;
  grid-template-columns: 260px 1fr;
  height: calc(100% - 60px);
  min-height: 0;

  @media (max-width: 767px) {
    grid-template-columns: 1fr;
  }
}

/* 非邮件页：整列隐藏（保留 DOM，切回来时文件夹不用重新拉） */
.main-box.no-nav {
  grid-template-columns: 1fr;

  .nav-col {
    display: none;
  }
}

.nav-col {
  min-width: 0;
  overflow: hidden;

  @media (max-width: 767px) {
    display: none;
  }
}

.main-box-show {
  display: grid;
  grid-template-columns: 260px  1fr;
  height: calc(100% - 60px);
  @media (max-width: 767px) {
    grid-template-columns: 1fr;
  }
}

.main-box-hide {
  display: grid;
  grid-template-columns: 1fr;
  height: calc(100% - 60px);
}


.main-view {
  background: var(--el-bg-color);
}


.navigation {
  height: 30px;
  border-bottom: solid 1px var(--el-menu-border-color);
  display: inline-flex;
  justify-items: center;
  align-items: center;
  width: 100%;
  .tag {
    background: var(--el-bg-color);
    margin-left: 5px;
  }
}
</style>
