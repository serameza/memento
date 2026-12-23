declare module 'web-animations-js'

declare module 'turndown-plugin-gfm' {
  import TurndownService from 'turndown'
  export function gfmHeadings(service: TurndownService): void
  export function tables(service: TurndownService): void
  export function taskListItems(service: TurndownService): void
  export function strikethrough(service: TurndownService): void
  export function gfm(service: TurndownService): void
}
declare module 'muuri'

declare module 'jalaali-js' {
  export function toJalaali(
    gy: number,
    gm: number,
    gd: number,
  ): { jy: number; jm: number; jd: number }
  export function toJalaali(date: Date): { jy: number; jm: number; jd: number }
  export function toGregorian(
    jy: number,
    jm: number,
    jd: number,
  ): { gy: number; gm: number; gd: number }
  export function jalaaliMonthLength(jy: number, jm: number): number
}
