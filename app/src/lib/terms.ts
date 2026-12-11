export type TermsKind = 'service' | 'privacy' | 'location';

export const TERMS: Record<TermsKind, { title: string; body: string }> = {
  service: {
    title: '서비스 이용약관',
    body: '서비스 이용약관 전문은 법률 검토 뒤 확정합니다. 시험판에서는 이 자리에 초안을 둡니다.',
  },
  privacy: {
    title: '개인정보 처리방침',
    body:
      '개인정보 처리방침 전문은 법률 검토 뒤 확정합니다.\n\n' +
      '시험판 기준: 이름·계정은 받지 않습니다. 정확한 위치는 휴대폰 안에서만 쓰고, 서버에는 약 1km 크기 구역 번호만 보냅니다. 사진은 휴대폰에만 저장합니다.',
  },
  location: {
    title: '위치정보 이용약관',
    body:
      '위치정보 이용약관 전문은 법률 검토 뒤 확정합니다.\n\n' +
      '위치는 등록한 매장 근처에 왔는지 확인하는 데만 씁니다. 위치 기반 광고·마케팅에는 쓰지 않습니다.',
  },
};
