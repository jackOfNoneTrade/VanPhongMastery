import { useState } from 'react';
import {
  PALETTE_SWATCHES,
  PIXEL_ICON_NAMES,
  PixelBadge,
  PixelButton,
  PixelIcon,
  PixelInput,
  PixelModal,
  PixelProgressBar,
  PixelTabs,
  PixelTextarea,
  PixelToast,
} from '../../ui/pixel';
import { TransitionsPlayground } from './TransitionsPlayground';

const VIETNAMESE_FONT_TEST = 'Bắt đầu luyện tập · Ắ ặ ỳ ữ ệ ổ Đ đ';

/**
 * /ui-kit showcase displaying every Pixel Office component, the exact 7-color palette,
 * all 19 crisp pixel SVG icons, interactive modal/toast/tabs/typing feedback,
 * and mandatory Vietnamese pixel font diacritics test string.
 */
export function UiKitPage() {
  const [tab, setTab] = useState<'learn' | 'practice' | 'compiler'>('learn');
  const [modalOpen, setModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sampleText, setSampleText] = useState('\\frac{a}{b} + \\sqrt{c}');

  return (
    <div className="space-y-6 pb-8 text-[#000181]">
      {/* 1. Mandatory Vietnamese Pixel Font Verification */}
      <section className="border-2 border-[#000181] bg-[#FAF8F5] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000181] pb-2">
          <h2 className="font-pixel text-lg font-bold">
            Kiểm thử font pixel tiếng Việt (Pixelify Sans)
          </h2>
          <PixelBadge tone="lime">Kiểm tra dấu</PixelBadge>
        </div>

        <div className="space-y-3">
          <p className="font-pixel text-3xl font-bold leading-snug text-[#000181]">
            {VIETNAMESE_FONT_TEST}
          </p>
          <p className="font-pixel inline-block border-2 border-[#000181] bg-[#D0FFA4] px-3 py-1.5 text-xl font-bold text-[#000181]">
            {VIETNAMESE_FONT_TEST}
          </p>
          <p className="font-pixel text-base font-semibold text-[#006EE9]">
            Nhãn UI chữ thường, không giãn rộng, không scanline, không glow neon, không bo góc.
          </p>
        </div>
      </section>

      {/* 2. Exact 7-Color Office Palette Swatches */}
      <section className="border-2 border-[#000181] bg-[#FAF8F5] p-5">
        <div className="mb-3 flex items-center justify-between border-b-2 border-[#000181] pb-2">
          <h2 className="font-pixel text-lg font-bold">
            Bảng màu Văn phòng (6 màu chính + 1 màu báo lỗi)
          </h2>
          <PixelBadge tone="sunny">Tương phản ≥ 4.5:1</PixelBadge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PALETTE_SWATCHES.map((swatch) => (
            <div
              key={swatch.token}
              className="border-2 border-[#000181] bg-[#FAF8F5] p-3"
            >
              <div
                className="flex h-12 items-center justify-between border-2 border-[#000181] px-2.5 font-pixel text-sm font-bold"
                style={{
                  backgroundColor: swatch.sampleBg,
                  color: swatch.sampleFg,
                }}
              >
                <span>Aa Ắ ặ</span>
                <span className="font-mono text-xs">{swatch.hex}</span>
              </div>
              <p className="mt-2 font-pixel text-base font-bold text-[#000181]">
                {swatch.name}
              </p>
              <p className="font-mono text-xs font-semibold text-[#006EE9]">
                {swatch.token}
              </p>
              <p className="mt-1 text-xs leading-snug text-[#000181]">
                {swatch.role}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Buttons, Tabs, Badges, Modal, Toast */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="border-2 border-[#000181] bg-[#FAF8F5] p-5 space-y-4">
          <h2 className="border-b-2 border-[#000181] pb-2 font-pixel text-lg font-bold">
            PixelButton, PixelTabs &amp; PixelBadge
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <PixelButton
              variant="primary"
              onClick={() => setToastMsg('Đã bấm nút chính (Blue Raspberry)!')}
            >
              Nút chính
            </PixelButton>
            <PixelButton
              variant="secondary"
              onClick={() => setModalOpen(true)}
            >
              Mở hộp thoại OS
            </PixelButton>
            <PixelButton
              variant="danger"
              onClick={() => setToastMsg('Cảnh báo thao tác nguy hiểm!')}
            >
              Báo lỗi / Xóa
            </PixelButton>
          </div>

          <PixelTabs<'learn' | 'practice' | 'compiler'>
            activeId={tab}
            onSelect={setTab}
            tabs={[
              { id: 'learn', label: 'Học', icon: 'book' },
              { id: 'practice', label: 'Ôn tập', icon: 'keyboard' },
              { id: 'compiler', label: 'Compiler', icon: 'printer' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <PixelBadge tone="lime">Đúng · Lime</PixelBadge>
            <PixelBadge tone="blue">Học · Blue</PixelBadge>
            <PixelBadge tone="violet">Ôn tập · Violet</PixelBadge>
            <PixelBadge tone="sunny">Tường · Sunny</PixelBadge>
            <PixelBadge tone="night">Night Skies</PixelBadge>
            <PixelBadge tone="error">Lỗi · Error</PixelBadge>
          </div>

          {/* Window title bar color samples */}
          <div className="space-y-1.5 pt-1">
            <p className="font-pixel text-sm font-bold">
              Màu thanh tiêu đề cửa sổ theo tab:
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              <div className="border-2 border-[#000181] bg-[#006EE9] px-2.5 py-1 font-pixel text-sm font-bold text-[#FAF8F5]">
                Học (Blue Raspberry)
              </div>
              <div className="border-2 border-[#000181] bg-[#E8A0FF] px-2.5 py-1 font-pixel text-sm font-bold text-[#000181]">
                Ôn tập (Violet)
              </div>
              <div className="border-2 border-[#000181] bg-[#D0FFA4] px-2.5 py-1 font-pixel text-sm font-bold text-[#000181]">
                Compiler (Lime)
              </div>
            </div>
          </div>
        </section>

        <section className="border-2 border-[#000181] bg-[#FAF8F5] p-5 space-y-4">
          <h2 className="border-b-2 border-[#000181] pb-2 font-pixel text-lg font-bold">
            Input, Textarea, ProgressBar &amp; Phản hồi gõ
          </h2>

          <div>
            <label className="mb-1 block font-pixel text-sm font-bold">
              PixelInput
            </label>
            <PixelInput
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              aria-label="Mẫu PixelInput"
            />
          </div>

          <div>
            <label className="mb-1 block font-pixel text-sm font-bold">
              PixelTextarea (≥ 16px, nền giấy)
            </label>
            <PixelTextarea
              rows={2}
              defaultValue="Nội dung đọc và gõ luôn dùng nền giấy #FAF8F5, chữ Night Skies #000181."
              aria-label="Mẫu PixelTextarea"
            />
          </div>

          <PixelProgressBar value={70} max={100} segments={10} />

          <div className="border-2 border-[#000181] bg-[#FAF8F5] p-3 font-mono text-base">
            <span className="bg-[#D0FFA4] px-1 text-[#000181]">
              \frac&#123;a&#125;&#123;b&#125;
            </span>{' '}
            <span className="practice-char-error font-semibold">\sai_lenh</span>
          </div>
        </section>
      </div>

      {/* 4. Transitions Playground (A, B, C, D + speed + simulated reduced-motion) */}
      <TransitionsPlayground />

      {/* 5. All 19 Crisp 16x16 Pixel Icons */}
      <section className="border-2 border-[#000181] bg-[#FAF8F5] p-5">
        <h2 className="mb-3 border-b-2 border-[#000181] pb-2 font-pixel text-lg font-bold">
          Bộ PixelIcon ({PIXEL_ICON_NAMES.length} biểu tượng SVG lưới nguyên 16×16)
        </h2>

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-7">
          {PIXEL_ICON_NAMES.map((name) => (
            <div
              key={name}
              className="flex flex-col items-center gap-2 border-2 border-[#000181] bg-[#FAF8F5] p-3"
            >
              <PixelIcon name={name} size={24} className="text-[#000181]" />
              <span className="font-mono text-xs font-semibold text-[#000181]">
                {name}
              </span>
            </div>
          ))}
        </div>
      </section>

      <PixelModal
        open={modalOpen}
        title="Hộp thoại VanPhongOS"
        accent="blue"
        onClose={() => setModalOpen(false)}
      >
        <p className="text-base leading-relaxed text-[#000181]">
          Hộp thoại kiểu cửa sổ hệ điều hành mini: viền Night Skies sắc nét,
          không bo góc, tương phản cao.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <PixelButton variant="secondary" onClick={() => setModalOpen(false)}>
            Đóng
          </PixelButton>
        </div>
      </PixelModal>

      <PixelToast
        message={toastMsg}
        tone="lime"
        onDismiss={() => setToastMsg(null)}
      />
    </div>
  );
}
