// Offline design study, outside Next routes. Build with node docs/ccb-engineering/F02-product-design/build.mjs
import {readFile,writeFile} from 'node:fs/promises'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import * as lucide from 'lucide-react'
const local=path=>new URL(path,import.meta.url)
const read=name=>readFile(local(name),'utf8')
const icons='House ChartNoAxesCombined BriefcaseBusiness MessagesSquare Wallet Settings SlidersHorizontal ArrowUpRight ArrowRight ArrowLeft ChevronDown ChevronRight ChevronLeft Plus Search Check CircleCheck Clock3 LockKeyhole CalendarDays MapPin Users Bookmark Send X Monitor Smartphone Menu Compass PanelLeft Bell ReceiptText FileText CircleDashed CircleDot LayoutGrid ListFilter Eye EyeOff Mail Info CircleHelp RotateCcw PanelsTopLeft ShieldCheck Ellipsis CircleUserRound CalendarRange ListChecks Download Building2 SquarePen Sparkles UserRoundSearch TriangleAlert'.split(' ')
const symbols=icons.map(name=>renderToStaticMarkup(createElement(lucide[name])).replace(/<svg[^>]*>/,'<symbol viewBox="0 0 24 24" id="i'+name+'">').replace('</svg>','</symbol>')).join('')
const license=await readFile('node_modules/lucide-react/LICENSE','utf8')
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self' data: file:; img-src data:; frame-src 'self' file:; form-action 'none'; base-uri 'none'"><title>CCB India · Design study</title><style>${await read('study.css')}</style></head><body>
<!-- Artwork and data are fictional. Lucide icons\n${license.replaceAll('--','—')} -->
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbols}</svg>
<div id="switcher"></div><div id="screen"></div><dialog id="detail"></dialog><div id="notice" role="status"></div>
<script>${await read('art.js')}\n${await read('study.js')}</script></body></html>`
await writeFile(local('index.html'),html)
console.log('Offline study',Buffer.byteLength(html),'bytes')
