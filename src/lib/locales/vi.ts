import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'đã có sự kiện khác vào giờ này',
    closed: 'ngoài giờ làm việc',
    rule: 'vị trí này không được phép'
}

export const vi: SchedulerLabels = {
    today: 'Hôm nay',
    previous: 'Trước',
    next: 'Sau',
    month: 'Tháng',
    week: 'Tuần',
    day: 'Ngày',
    agenda: 'Lịch trình',
    year: 'Năm',
    resourceDay: 'Tài nguyên',
    timelineDay: 'Dòng thời gian ngày',
    timelineWeek: 'Dòng thời gian tuần',
    timelineMonth: 'Dòng thời gian tháng',
    allDay: 'Cả ngày',
    views: 'Chế độ xem',
    menu: 'Ẩn hiện thanh bên',
    sidebar: 'Lịch',
    actions: 'Thao tác khác',
    noEvents: 'Không có sự kiện',
    calendars: 'Lịch của tôi',
    searchEvents: 'Tìm sự kiện',
    unscheduled: 'Chưa xếp lịch',
    unassigned: 'Chưa phân công',
    newEvent: 'Sự kiện mới',
    createEvent: 'Tạo sự kiện',
    openEvent: 'Mở chi tiết',
    more: (count) => `+${count} nữa`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, không có sự kiện` : `${date}, ${count} sự kiện`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `T${week}`,
    weekNumberLabel: (week) => `Tuần ${week}`,
    eventCount: (count) => `${count} sự kiện`,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} giờ` : '', minutes > 0 ? `${minutes} phút` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Lịch, chế độ ${view}`,
    event: (event, start, end) => `${event.title}, từ ${start} đến ${end}`,
    close: 'Đóng',
    deleteEvent: 'Xoá sự kiện',
    recurring: {
        editTitle: 'Sửa sự kiện lặp lại',
        deleteTitle: 'Xoá sự kiện lặp lại',
        occurrence: 'Chỉ sự kiện này',
        following: 'Sự kiện này và các sự kiện sau',
        series: 'Tất cả sự kiện',
        save: 'Lưu',
        delete: 'Xoá',
        cancel: 'Huỷ'
    },
    announce: {
        created: (event) => `Đã tạo ${event.title}`,
        moved: (event, start) => `Đã chuyển ${event.title} sang ${start}`,
        resized: (event, end) => `${event.title} nay kết thúc lúc ${end}`,
        resizedStart: (event, start) => `${event.title} nay bắt đầu lúc ${start}`,
        moveStarted: (event) =>
            `Đang di chuyển ${event.title}. Phím mũi tên để thay đổi, Enter để lưu, Escape để huỷ`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Đang đổi giờ bắt đầu của ${event.title}. Phím mũi tên để thay đổi, Enter để lưu, Escape để huỷ`
                : `Đang đổi giờ kết thúc của ${event.title}. Phím mũi tên để thay đổi, Enter để lưu, Escape để huỷ`,
        deleted: (event) => `Đã xoá ${event.title}`,
        updated: (event) => `Đã cập nhật ${event.title}`,
        selected: (event) => `Đã chọn ${event.title}`,
        notEditable: (event) => `Không thể sửa ${event.title}`,
        refused: (event, reason) => `Không thể đặt ${event.title} ở đây: ${REFUSED[reason]}`,
        cancelled: 'Đã huỷ',
        reverted: (event) => `Không lưu được ${event.title}, đã hoàn tác`,
        conflict: (event) => `${event.title} đã bị thay đổi ở nơi khác`,
        undone: (event) => `Đã hoàn tác thay đổi của ${event.title}`,
        redone: (event) => `Đã làm lại thay đổi của ${event.title}`,
        outdated: (event) => `${event.title} đã thay đổi sau đó nên không khôi phục`
    }
}
