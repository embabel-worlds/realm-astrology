/*
 * Births that are easy to get wrong, and one chart's signs as astro-seek publishes them.
 *
 * From the test fixtures of deepnatal 0.1.3 (https://github.com/breezefeng/deepnatal), with the
 * descriptions put into English. No other part of it is used. Its licence:
 *
 * MIT License
 *
 * Copyright (c) 2026 deepnatal.com
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
export interface AwkwardBirth {
  name: string;
  covers: string;
  birth: { date: string; time: string; timezone: string; latitude: number; longitude: number };
  expectHouseSystem?: string;
  expectThrows?: boolean;
}

export const FIXTURES: AwkwardBirth[] = [
  {"name":"china-dst-1988-summer","covers":"born during China's summer time of 1986 to 1991, +9 and not +8","birth":{"date":"1988-07-15","time":"14:30","timezone":"Asia/Shanghai","latitude":31.23,"longitude":121.47}},
  {"name":"china-1988-winter","covers":"the winter of the same year, +8, for comparison","birth":{"date":"1988-01-15","time":"14:30","timezone":"Asia/Shanghai","latitude":31.23,"longitude":121.47}},
  {"name":"china-1992-after-abolition","covers":"after China gave summer time up in 1992, +8","birth":{"date":"1992-07-15","time":"14:30","timezone":"Asia/Shanghai","latitude":31.23,"longitude":121.47}},
  {"name":"taiwan-dst-1979","covers":"Taiwan's summer time of 1979, +9","birth":{"date":"1979-07-15","time":"12:00","timezone":"Asia/Taipei","latitude":25.03,"longitude":121.56}},
  {"name":"taiwan-modern","covers":"Taiwan today, +8","birth":{"date":"2000-03-21","time":"08:00","timezone":"Asia/Taipei","latitude":25.03,"longitude":121.56}},
  {"name":"japan-ghq-dst-1950","covers":"Japan's summer time of 1948 to 1951, +10","birth":{"date":"1950-07-15","time":"12:00","timezone":"Asia/Tokyo","latitude":35.68,"longitude":139.69}},
  {"name":"japan-modern","covers":"Japan today, +9","birth":{"date":"1995-11-03","time":"06:20","timezone":"Asia/Tokyo","latitude":35.68,"longitude":139.69}},
  {"name":"pre-1970-new-york","covers":"the database's early rules, before 1970","birth":{"date":"1962-03-21","time":"23:45","timezone":"America/New_York","latitude":40.71,"longitude":-74.01}},
  {"name":"pre-1970-london","covers":"Britain's year-round summer time of 1968 to 1971","birth":{"date":"1969-06-15","time":"09:00","timezone":"Europe/London","latitude":51.51,"longitude":-0.13}},
  {"name":"high-latitude-tromso","covers":"69.65 north, where Placidus fails and whole-sign houses are used","birth":{"date":"1990-01-10","time":"03:00","timezone":"Europe/Oslo","latitude":69.65,"longitude":18.96},"expectHouseSystem":"whole-sign"},
  {"name":"just-below-latitude-limit","covers":"65.9 north, just inside the limit, so still Placidus","birth":{"date":"1990-01-10","time":"03:00","timezone":"Europe/Helsinki","latitude":65.9,"longitude":25.47},"expectHouseSystem":"placidus"},
  {"name":"southern-high-latitude","covers":"68 south: the limit holds in both hemispheres","birth":{"date":"1985-06-21","time":"12:00","timezone":"America/Argentina/Ushuaia","latitude":-68,"longitude":-65},"expectHouseSystem":"whole-sign"},
  {"name":"guard-timezone-mismatch","covers":"Taipei's zone with New York's coordinates, which must be refused","birth":{"date":"1990-05-05","time":"10:00","timezone":"Asia/Taipei","latitude":40.71,"longitude":-74.01},"expectThrows":true},
  {"name":"local-midnight-crossing-utc-back","covers":"00:30 local, the day before in UTC","birth":{"date":"2001-05-10","time":"00:30","timezone":"Asia/Taipei","latitude":25.03,"longitude":121.56}},
  {"name":"local-late-night-crossing-utc-forward","covers":"23:50 local, the day after in UTC","birth":{"date":"2001-05-10","time":"23:50","timezone":"America/Los_Angeles","latitude":34.05,"longitude":-118.24}},
  {"name":"dateline-kiritimati","covers":"UTC+14, the easternmost zone","birth":{"date":"2010-01-01","time":"02:00","timezone":"Pacific/Kiritimati","latitude":1.87,"longitude":-157.4}},
  {"name":"half-hour-offset-india","covers":"a half-hour offset, +5:30","birth":{"date":"1987-09-09","time":"17:45","timezone":"Asia/Kolkata","latitude":28.61,"longitude":77.21}},
  {"name":"quarter-hour-offset-nepal","covers":"a quarter-hour offset, +5:45","birth":{"date":"1993-04-12","time":"10:15","timezone":"Asia/Kathmandu","latitude":27.72,"longitude":85.32}},
  {"name":"sun-at-sign-boundary","covers":"near the equinox, with the Sun on the edge of Aries","birth":{"date":"2000-03-20","time":"07:35","timezone":"UTC","latitude":0,"longitude":0}},
  {"name":"mercury-retrograde","covers":"while Mercury was retrograde","birth":{"date":"2020-02-20","time":"12:00","timezone":"Europe/Berlin","latitude":52.52,"longitude":13.41}},
  {"name":"southern-hemisphere-sydney","covers":"the southern hemisphere, in its summer time","birth":{"date":"1996-12-25","time":"15:30","timezone":"Australia/Sydney","latitude":-33.87,"longitude":151.21}},
];

export const EXTERNAL_CHECKS: { fixtureName: string; source: string; fetchedAt: string; signs: Record<string, string> }[] = [
  {
    "fixtureName": "china-dst-1988-summer",
    "source": "horoscopes.astro-seek.com (Placidus, tropical)",
    "fetchedAt": "2026-08-25",
    "signs": {
      "ascendant": "scorpio",
      "sun": "cancer",
      "moon": "leo",
      "mercury": "cancer",
      "venus": "gemini",
      "mars": "aries",
      "jupiter": "taurus",
      "saturn": "sagittarius",
      "uranus": "sagittarius",
      "neptune": "capricorn",
      "pluto": "scorpio"
    }
  }
];
