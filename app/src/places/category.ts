import { normalizeBrand } from '@/lib/brand';

const SHOPPING_CATEGORIES = new Set(
  [
    '쇼핑', '쇼핑센터', '쇼핑몰', '생활용품점', '문구,사무용품', '슈퍼마켓',
    '대형마트', '할인점', '백화점', '편의점', '화장품', '의류',
    // 기존 캐시에 남아 있는 말단 분류.
    '다이소', '올리브영', '이마트',
  ].map(normalizeBrand),
);

export function isShoppingCategory(category: string | null): boolean {
  return category?.split('>').some((part) => SHOPPING_CATEGORIES.has(normalizeBrand(part))) ?? false;
}

export function placeCategoryLabel(category: string | null): string | undefined {
  return category?.split('>').pop()?.trim() || undefined;
}
