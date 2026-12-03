const districts = [
  { name: 'Angul', cities: ['Angul', 'Talcher'] },
  { name: 'Balangir', cities: ['Balangir', 'Titilagarh'] },
  { name: 'Balasore', cities: ['Balasore', 'Jaleswar'] },
  { name: 'Bargarh', cities: ['Bargarh'] },
  { name: 'Bhadrak', cities: ['Bhadrak'] },
  { name: 'Boudh', cities: ['Boudh'] },
  { name: 'Cuttack', cities: ['Cuttack', 'Athagarh'] },
  { name: 'Deogarh', cities: ['Deogarh'] },
  { name: 'Dhenkanal', cities: ['Dhenkanal'] },
  { name: 'Gajapati', cities: ['Paralakhemundi'] },
  { name: 'Ganjam', cities: ['Berhampur', 'Chhatrapur', 'Gopalpur'] },
  { name: 'Jagatsinghpur', cities: ['Jagatsinghpur', 'Paradip'] },
  { name: 'Jajpur', cities: ['Jajpur', 'Vyasanagar'] },
  { name: 'Jharsuguda', cities: ['Jharsuguda', 'Belpahar'] },
  { name: 'Kalahandi', cities: ['Bhawanipatna'] },
  { name: 'Kandhamal', cities: ['Phulbani'] },
  { name: 'Kendrapara', cities: ['Kendrapara'] },
  { name: 'Keonjhar', cities: ['Kendujhar'] },
  { name: 'Khordha', cities: ['Bhubaneswar', 'Khordha'] },
  { name: 'Koraput', cities: ['Koraput', 'Jeypore'] },
  { name: 'Malkangiri', cities: ['Malkangiri'] },
  { name: 'Mayurbhanj', cities: ['Baripada', 'Rairangpur'] },
  { name: 'Nabarangpur', cities: ['Nabarangpur'] },
  { name: 'Nayagarh', cities: ['Nayagarh'] },
  { name: 'Nuapada', cities: ['Nuapada', 'Khariar'] },
  { name: 'Puri', cities: ['Puri'] },
  { name: 'Rayagada', cities: ['Rayagada'] },
  { name: 'Sambalpur', cities: ['Sambalpur'] },
  { name: 'Subarnapur', cities: ['Subarnapur', 'Sonepur'] },
  { name: 'Sundargarh', cities: ['Sundargarh', 'Rourkela'] },
];

const cities = districts.flatMap((district) => district.cities.map((name) => ({
  name,
  district: district.name,
}))).sort((a, b) => a.name.localeCompare(b.name));

const cityNames = cities.map((city) => city.name);
const cityRegexes = cityNames.map((name) => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:,\\s*(?:Odisha|${cities.find((city) => city.name === name).district}))?$`, 'i'));

function findCity(name, district) {
  return cities.find((city) => city.name.toLowerCase() === String(name || '').trim().toLowerCase()
    && city.district.toLowerCase() === String(district || '').trim().toLowerCase());
}

function isOdishaCity(name) {
  return cities.some((city) => city.name.toLowerCase() === String(name || '').trim().toLowerCase());
}

module.exports = { districts, cities, cityNames, cityRegexes, findCity, isOdishaCity };
