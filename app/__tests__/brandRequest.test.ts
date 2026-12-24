import { requestBrand } from '@/places/brandRequest';

import { memoryRepo } from './helpers/memoryDb';

const mockRepo = memoryRepo();
const mockSend = jest.fn(async () => {});
jest.mock('@/db', () => ({ getRepo: () => mockRepo }));
jest.mock('@/places/api', () => ({ sendBrandRequest: () => mockSend() }));

it('같은 이름은 한 번만 보낸다', async () => {
  expect(await requestBrand('가상문구')).toBe('sent');
  expect(await requestBrand('가상문구')).toBe('already');
  expect(mockSend).toHaveBeenCalledTimes(1);
});

it('응답을 기다리는 사이 모두 지우면 가게 이름을 다시 저장하지 않는다', async () => {
  mockSend.mockImplementationOnce(async () => mockRepo.wipeUserData());
  expect(await requestBrand('가상서점')).toBe('sent');
  expect(mockRepo.wasBrandRequested('가상서점')).toBe(false);
});
