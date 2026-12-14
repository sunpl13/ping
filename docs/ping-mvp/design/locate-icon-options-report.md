# Ping 현위치로 이동 아이콘 시안

- [HTML 미리보기](locate-icon-options.html) · `docs/ping-mvp/design/locate-icon-options.html`
- [PNG 미리보기](locate-icon-options.png) · `docs/ping-mvp/design/locate-icon-options.png`

각 시안을 44×44 버튼에 넣은 24px 모습과 독립된 48px 확대 모습으로 비교했다. 버튼은 앱의 카드색, 테두리, 14px 모서리 반경을 재현했다. 라임은 시안 이름에 사용했고 비교용 아이콘의 선은 모두 앱의 `colors.text`를 사용했다.

아래 코드는 `app/src/ui/icons.tsx`의 기존 `Props`, `base`, `Svg`, `Path`, `Circle`을 사용한다. 시안을 선택한 뒤 반영할 때는 온보딩의 위치 안내도 현재 `LocateIcon`을 공유한다는 점을 고려한다.

## A · 안쪽 눈금

큰 원에 안쪽으로 향하는 짧은 눈금 네 개와 중심점을 넣었습니다.

```tsx
export const LocateIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Circle cx={12} cy={12} r={8} />
    <Path d="M12 4v2.5M20 12h-2.5M12 20v-2.5M4 12h2.5M12 12h.01" />
  </Svg>
);
```

## B · 바깥 눈금

작은 원에서 눈금 네 개가 바깥으로 뻗고, 가운데를 비웠습니다.

```tsx
export const LocateIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Circle cx={12} cy={12} r={6.5} />
    <Path d="M12 3v2.5M21 12h-2.5M12 21v-2.5M3 12h2.5" />
  </Svg>
);
```

## C · 열린 원

원을 네 방향에서 끊어 눈금 자리에 여백을 두고, 가운데에 작은 원을 넣었습니다.

```tsx
export const LocateIcon = (p: Props) => (
  <Svg {...base(p)}>
    <Path d="M14 4.25a8 8 0 0 1 5.75 5.75m0 4A8 8 0 0 1 14 19.75m-4 0A8 8 0 0 1 4.25 14m0-4A8 8 0 0 1 10 4.25" />
    <Circle cx={12} cy={12} r={1.6} />
  </Svg>
);
```

