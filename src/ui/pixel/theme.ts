/**
 * Pixel Office theme tokens for VanPhongMastery.
 * Strictly limited to the 6 core office colors + 1 error color (#E5174F).
 */
export const PIXEL_THEME = {
  lime: '#D0FFA4',
  night: '#000181',
  violet: '#E8A0FF',
  blue: '#006EE9',
  sunny: '#83E7FF',
  paper: '#FAF8F5',
  error: '#E5174F',
} as const;

export interface PaletteSwatch {
  name: string;
  role: string;
  token: string;
  hex: string;
  sampleBg: string;
  sampleFg: string;
}

export const PALETTE_SWATCHES: readonly PaletteSwatch[] = [
  {
    name: 'Powdered Lime',
    role: 'Màn hình sáng, cây cảnh, trạng thái đúng, tab Compiler',
    token: '--px-lime',
    hex: PIXEL_THEME.lime,
    sampleBg: PIXEL_THEME.lime,
    sampleFg: PIXEL_THEME.night,
  },
  {
    name: 'Night Skies',
    role: 'Bàn làm việc, khung màn hình, taskbar, chữ chính',
    token: '--px-night',
    hex: PIXEL_THEME.night,
    sampleBg: PIXEL_THEME.night,
    sampleFg: PIXEL_THEME.paper,
  },
  {
    name: 'Violet',
    role: 'Thảm sàn văn phòng, thanh tiêu đề tab Ôn tập',
    token: '--px-violet',
    hex: PIXEL_THEME.violet,
    sampleBg: PIXEL_THEME.violet,
    sampleFg: PIXEL_THEME.night,
  },
  {
    name: 'Blue Raspberry',
    role: 'Ghế, nút chính, liên kết, thanh tiêu đề tab Học',
    token: '--px-blue',
    hex: PIXEL_THEME.blue,
    sampleBg: PIXEL_THEME.blue,
    sampleFg: PIXEL_THEME.paper,
  },
  {
    name: 'Sunny Skies',
    role: 'Tường văn phòng, bầu trời ngoài cửa sổ, wallpaper OS',
    token: '--px-sunny',
    hex: PIXEL_THEME.sunny,
    sampleBg: PIXEL_THEME.sunny,
    sampleFg: PIXEL_THEME.night,
  },
  {
    name: 'Giấy (Paper)',
    role: 'Nền vùng đọc bài học, editor, PDF, KaTeX, bảng trắng',
    token: '--px-paper',
    hex: PIXEL_THEME.paper,
    sampleBg: PIXEL_THEME.paper,
    sampleFg: PIXEL_THEME.night,
  },
  {
    name: 'Báo lỗi (Error)',
    role: 'Màu duy nhất ngoài bảng — cảnh báo, lỗi, nút nguy hiểm',
    token: '--px-error',
    hex: PIXEL_THEME.error,
    sampleBg: PIXEL_THEME.error,
    sampleFg: PIXEL_THEME.paper,
  },
] as const;
