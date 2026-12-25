import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: '同じ時間に別の予定があります',
    closed: '営業時間外です',
    rule: 'この場所は許可されていません'
}

export const ja: SchedulerLabels = {
    today: '今日',
    previous: '前へ',
    next: '次へ',
    month: '月',
    week: '週',
    day: '日',
    agenda: '予定リスト',
    year: '年',
    resourceDay: 'リソース',
    timelineDay: '日のタイムライン',
    timelineWeek: '週のタイムライン',
    timelineMonth: '月のタイムライン',
    allDay: '終日',
    views: '表示',
    menu: 'サイドバーの表示切り替え',
    sidebar: 'カレンダー',
    actions: 'その他の操作',
    noEvents: '予定はありません',
    calendars: 'マイカレンダー',
    searchEvents: '予定を検索',
    unscheduled: '未設定の予定',
    unassigned: '未割り当て',
    newEvent: '新しい予定',
    createEvent: '予定を作成',
    openEvent: '詳細を開く',
    more: (count) => `他 ${count} 件`,
    dayCell: (date, count) => (count === 0 ? `${date}、予定なし` : `${date}、予定 ${count} 件`),
    holidayDate: (date, holiday) => `${date}、${holiday}`,
    weekNumber: (week) => `第${week}週`,
    weekNumberLabel: (week) => `第${week}週`,
    eventCount: (count) => `${count} 件`,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours}時間` : '', minutes > 0 ? `${minutes}分` : '']
            .filter(Boolean)
            .join(''),
    grid: (view) => `カレンダー、${view}表示`,
    event: (event, start, end) => `${event.title}、${start}から${end}まで`,
    close: '閉じる',
    deleteEvent: '予定を削除',
    recurring: {
        editTitle: '繰り返しの予定を編集',
        deleteTitle: '繰り返しの予定を削除',
        occurrence: 'この予定',
        following: 'これ以降のすべての予定',
        series: 'すべての予定',
        save: '保存',
        delete: '削除',
        cancel: 'キャンセル'
    },
    announce: {
        created: (event) => `${event.title} を作成しました`,
        moved: (event, start) => `${event.title} を ${start} に移動しました`,
        resized: (event, end) => `${event.title} の終了を ${end} に変更しました`,
        resizedStart: (event, start) => `${event.title} の開始を ${start} に変更しました`,
        moveStarted: (event) =>
            `${event.title} を移動中。矢印キーで変更、Enter で保存、Escape でキャンセル`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `${event.title} の開始を変更中。矢印キーで変更、Enter で保存、Escape でキャンセル`
                : `${event.title} の終了を変更中。矢印キーで変更、Enter で保存、Escape でキャンセル`,
        deleted: (event) => `${event.title} を削除しました`,
        updated: (event) => `${event.title} を更新しました`,
        selected: (event) => `${event.title} を選択しました`,
        notEditable: (event) => `${event.title} は編集できません`,
        refused: (event, reason) => `${event.title} はここに配置できません: ${REFUSED[reason]}`,
        cancelled: 'キャンセルしました',
        reverted: (event) => `${event.title} を保存できなかったため、変更を元に戻しました`,
        conflict: (event) => `${event.title} は別の場所で更新されました`,
        undone: (event) => `${event.title} の変更を元に戻しました`,
        redone: (event) => `${event.title} の変更をやり直しました`,
        outdated: (event) => `${event.title} はその後変更されているため、復元しませんでした`
    }
}
