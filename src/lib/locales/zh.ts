import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: '该时间已有其他活动',
    closed: '不在营业时间内',
    rule: '此位置不允许'
}

export const zh: SchedulerLabels = {
    today: '今天',
    previous: '上一个',
    next: '下一个',
    month: '月',
    week: '周',
    day: '日',
    agenda: '日程列表',
    year: '年',
    resourceDay: '资源',
    timelineDay: '日时间线',
    timelineWeek: '周时间线',
    timelineMonth: '月时间线',
    allDay: '全天',
    views: '视图',
    menu: '显示或隐藏侧边栏',
    sidebar: '日历',
    actions: '更多操作',
    noEvents: '没有日程',
    calendars: '我的日历',
    searchEvents: '搜索日程',
    unscheduled: '未安排',
    unassigned: '未分配',
    newEvent: '新建日程',
    createEvent: '创建日程',
    openEvent: '打开详情',
    more: (count) => `还有 ${count} 项`,
    dayCell: (date, count) => (count === 0 ? `${date}，没有日程` : `${date}，${count} 个日程`),
    holidayDate: (date, holiday) => `${date}，${holiday}`,
    weekNumber: (week) => `第${week}周`,
    weekNumberLabel: (week) => `第${week}周`,
    eventCount: (count) => `${count} 个日程`,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} 小时` : '', minutes > 0 ? `${minutes} 分钟` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `日历，${view}视图`,
    event: (event, start, end) => `${event.title}，${start} 至 ${end}`,
    close: '关闭',
    deleteEvent: '删除日程',
    recurring: {
        editTitle: '编辑重复日程',
        deleteTitle: '删除重复日程',
        occurrence: '此日程',
        following: '此日程及后续日程',
        series: '所有日程',
        save: '保存',
        delete: '删除',
        cancel: '取消'
    },
    announce: {
        created: (event) => `已创建 ${event.title}`,
        moved: (event, start) => `已将 ${event.title} 移至 ${start}`,
        resized: (event, end) => `${event.title} 现在于 ${end} 结束`,
        resizedStart: (event, start) => `${event.title} 现在于 ${start} 开始`,
        moveStarted: (event) => `正在移动 ${event.title}。方向键更改，Enter 保存，Escape 取消`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `正在更改 ${event.title} 的开始时间。方向键更改，Enter 保存，Escape 取消`
                : `正在更改 ${event.title} 的结束时间。方向键更改，Enter 保存，Escape 取消`,
        deleted: (event) => `已删除 ${event.title}`,
        updated: (event) => `已更新 ${event.title}`,
        selected: (event) => `已选择 ${event.title}`,
        notEditable: (event) => `无法编辑 ${event.title}`,
        refused: (event, reason) => `无法将 ${event.title} 放在此处：${REFUSED[reason]}`,
        cancelled: '已取消',
        reverted: (event) => `无法保存 ${event.title}，已撤销更改`,
        conflict: (event) => `${event.title} 已在其他地方更新`,
        undone: (event) => `已撤销对 ${event.title} 的更改`,
        redone: (event) => `已重做对 ${event.title} 的更改`,
        outdated: (event) => `${event.title} 之后已被更改，未恢复`
    }
}
