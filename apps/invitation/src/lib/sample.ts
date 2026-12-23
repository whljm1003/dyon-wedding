import type { Content } from './content'

/** 화면을 확인할 때 쓰는 가짜 내용. 실제 이름·계좌·연락처는 공개 저장소에 넣지 않고 관리 화면에서 입력한다. */
export const SAMPLE: Content = {
  groom: { name: '이몽룡', relation: '아들', birth: '1995-05-05', phone: '010-0000-0001', father: '이한림', fatherLate: false, fatherPhone: '010-0000-0003', mother: '김남원', motherLate: false, motherPhone: '' },
  bride: { name: '성춘향', relation: '딸', birth: '1996-04-08', phone: '010-0000-0002', father: '성참판', fatherLate: true, fatherPhone: '', mother: '김월매', motherLate: false, motherPhone: '010-0000-0004' },
  date: '2027-09-18', time: '13:00',
  venue: { name: '광한루원', hall: '잔디마당', address: '전북 남원시 요천로 1447', tel: '063-000-0000' },
  greeting: '단옷날 그네 아래에서 처음 만났습니다.\n그날부터 하루도 빠짐없이 웃었습니다.\n\n이제 한집에서 같은 아침을 맞으려 합니다.\n볕 좋은 가을날, 나무 그늘 아래로 오셔서\n저희의 첫날을 함께해 주세요.',
  video: { url: '', title: '단옷날부터 오늘까지' },
  travelTip: '예식 시간 앞뒤로 정문 앞 길이 많이 막힙니다. 남원역에서 셔틀버스를 타시는 편이 가장 편합니다.',
  ways: [
    { title: '셔틀버스', body: '남원역 1번 출구 앞에서 12시, 12시 30분에 출발합니다. 15분 걸립니다.\n돌아가는 버스는 오후 3시, 4시에 있습니다.' },
    { title: '기차', body: 'KTX 남원역에서 내려 셔틀버스나 택시를 타세요. 택시로 10분, 요금은 7천 원 정도입니다.' },
    { title: '시내버스', body: '광한루원 정류장에서 내려 정문까지 걸어서 3분입니다.' },
  ],
  parking: { name: '광한루원 서문 주차장', address: '전북 남원시 요천로 1449', fee: '하객은 3시간 무료입니다. 나가실 때 안내 데스크에서 차량 번호를 말씀해 주세요.', note: '12시 30분이 지나면 자리가 모자랄 수 있습니다. 가득 차면 걸어서 5분 거리인 요천 둔치 주차장을 이용해 주세요.' },
  guides: [
    { title: '야외 예식', body: '잔디밭이라 굽이 낮은 신발이 편합니다. 비가 오면 바로 옆 실내에서 진행합니다.' },
  ],
  photoIds: [],
  mono: true,
  accounts: [
    { side: 'groom', who: '신랑', bank: '한양은행', number: '000-0000-0001', holder: '이몽룡', payUrl: '' },
    { side: 'groom', who: '신랑 아버지', bank: '한양은행', number: '000-0000-0002', holder: '이한림', payUrl: '' },
    { side: 'bride', who: '신부', bank: '남원은행', number: '000-0000-0003', holder: '성춘향', payUrl: '' },
  ],
  rsvpOpen: true, albumKey: '', tearSound: true,
}
