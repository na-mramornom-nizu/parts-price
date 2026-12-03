import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {normalize,parseInput,cents,lookup,lookupAsync,priceText,csvText} from '../src/search.mjs';import {parseCSV} from '../inspect.mjs';
const data=JSON.parse(fs.readFileSync('output/data.json','utf8')),index=new Map(data.records.map(r=>[r[0],r]));
test('Оба прайс-листа и все уникальные номера перенесены',()=>{assert.equal(index.size,115088);assert.deepEqual(data.meta.sources.map(s=>s.rows),[31798,115090]);});
test('Пробелы, дефисы, регистр, неразрывные пробелы',()=>{for(const q of ['000-012-150-A','000 012 150 a','000\u00a0012\u200b150A'])assert.equal(normalize(q),'000012150A');});
test('Нули, суффиксы и символы не отбрасываются',()=>{assert.notEqual(normalize('000012150A'),normalize('12150A'));assert.notEqual(normalize('4M0807067E'),normalize('4M0807067E GRU'));assert.equal(normalize('6Q7803092C_41'),'6Q7803092C_41');assert.notEqual(normalize('А'),normalize('A'));});
test('Разделители списка не разбивают суффикс цвета',()=>assert.deepEqual(parseInput('4M0807067E GRU;\r\n000012150A,4M0698671\t\n'),['4M0807067E GRU','000012150A','4M0698671']));
test('Пустой ввод не становится номером',()=>assert.deepEqual(parseInput('  \r\n , ; \t'),[]));
test('Десятичные цены сохраняются точно',()=>{assert.equal(cents('4321,73'),432173);assert.equal(cents('3890.36'),389036);assert.equal(cents('0'),0);assert.equal(cents('0,1'),10);assert.equal(cents(''),null);assert.throws(()=>cents('123abc'));assert.throws(()=>cents('10,123'));});
test('Реальные цены совпадают с исходниками',()=>{assert.deepEqual(index.get('000012150A').slice(2),[[389036],[389036]]);assert.deepEqual(index.get('4M0698671').slice(2),[[516821],[432173]]);});
test('Все разные цены дубликата показаны без выбора первой',()=>{assert.deepEqual(index.get('5E0084220A287').slice(2),[[154097,139085],[123238,111312]]);assert.deepEqual(index.get('4CG853960GRU')[3],[6786743,6002322]);});
test('Идентичные строки объединяются',()=>assert.deepEqual(index.get('000979910A')[3],[310534]));
test('Пустая цена отличается от отсутствующего номера',()=>{assert.deepEqual(index.get('4K8857705LV04')[2],[null]);assert.equal(priceText([null]),'Цена не указана');assert.equal(priceText(null),'Номер не найден');assert.match(priceText([0]),/0,00/);});
test('Порядок и повтор запроса сохранены',()=>{const rows=lookup(['000012150A','missing','000012150A'],index);assert.equal(rows.length,3);assert.equal(rows[1].record,null);assert.equal(rows[0].record,rows[2].record);});
test('Никакого приблизительного подбора',()=>{for(const q of ['00001215','000012150AZ','M0698671'])assert.equal(lookup([q],index)[0].record,null);});
test('Особые реальные номера остаются доступны',()=>{assert.ok(index.get('MFSKMOBX4С'));assert.ok(index.get('6Q7803092C_41'));});
test('Кавычка дюймов внутри некавыченного поля не объединяет строки CSV',()=>assert.deepEqual(parseCSV('a;b\r\n1;колесо 17"\r\n2;другое\r\n'),[['a','b'],['1','колесо 17"'],['2','другое']]));
test('CSV с кавычками, разделителями и переносами',()=>assert.deepEqual(parseCSV('a;"b;c"\n"x";"два ""слова""\nновая строка"'),[['a','b;c'],['x','два "слова"\nновая строка']]));
test('Экспорт защищает Excel от формул в запросе',()=>{const text=csvText(lookup(['=1+1','@SUM(1)','000012150A'],index));assert.ok(text.startsWith('\uFEFF'));assert.ok(text.includes('"\'=1+1"'));assert.ok(text.includes('Данный номер не найден'));});
test('Все цены индекса — целые копейки либо явное отсутствие',()=>{for(const r of data.records)for(const list of r.slice(2))if(list)for(const n of list)assert.ok(n===null||Number.isSafeInteger(n)&&n>=0);});

const fixture=new Map(['AB','ABC','ABXC','XABC','A.C','A[1]','A?C','АВС'].map(k=>[k,[k,k,[100],null]]));
test('Маска в начале, конце, середине и несколько звёздочек',()=>{
 for(const [mask,expected] of [['AB*',['AB','ABC','ABXC']],['*ABC',['ABC','XABC']],['A*C',['ABC','ABXC','A.C','A?C']],['A**B*C',['ABC','ABXC']],['*B*',['AB','ABC','ABXC','XABC']]])assert.deepEqual(lookup([mask],fixture).map(r=>r.key),expected);
});
test('Звёздочка означает ноль символов, части не перекрываются',()=>{
 assert.equal(lookup(['AB*C'],fixture)[0].key,'ABC');
 assert.equal(lookup(['ABC*ABC'],fixture)[0].record,null);
 assert.equal(lookup(['*AB*BC'],new Map([['ABC',fixture.get('ABC')]]))[0].record,null);
});
test('Спецсимволы кроме звёздочки буквальные, кириллица отличается',()=>{
 assert.deepEqual(lookup(['A.*'],fixture).map(r=>r.key),['A.C']);
 assert.deepEqual(lookup(['A[*'],fixture).map(r=>r.key),['A[1]']);
 assert.deepEqual(lookup(['A?*'],fixture).map(r=>r.key),['A?C']);
 assert.deepEqual(lookup(['А*'],fixture).map(r=>r.key),['АВС']);
});
test('Смешанный список сохраняет последовательность, дубликаты и пустые результаты',()=>{
 const rows=lookup(['XABC','AB*','missing*','AB','AB*'],fixture);
 assert.deepEqual(rows.map(r=>r.queryIndex),[0,1,1,1,2,3,4,4,4]);
 assert.deepEqual(rows.map(r=>r.record?.[1]||r.query),['XABC','AB','ABC','ABXC','missing*','AB','AB','ABC','ABXC']);
 assert.deepEqual(rows.filter(r=>r.record).map(r=>r.queryIndex),[0,1,1,1,3,4,4,4]);
 const csv=csvText(rows);assert.ok(csv.indexOf('"XABC"')<csv.indexOf('"AB*"'));assert.ok(csv.includes('"missing*";""'));
});
test('Одна звёздочка возвращает весь реальный прайс без обрезки',()=>{
 const rows=lookup(['*'],index);assert.equal(rows.length,index.size);assert.deepEqual(rows.map(r=>r.key),[...index.keys()]);
});
test('Маски реальных номеров нормализуются, все цены сохранены',()=>{
 const rows=lookup([' 4m-0698* ','*GRU','5e0084220a*'],index);
 assert.ok(rows.some(r=>r.key==='4M0698671'&&r.queryIndex===0));
 assert.ok(rows.some(r=>r.key==='4M0807067EGRU'&&r.queryIndex===1));
 assert.deepEqual(rows.find(r=>r.key==='5E0084220A287').record.slice(2),[[154097,139085],[123238,111312]]);
});
test('Асинхронный поиск даёт те же строки и отменяет устаревший запрос',async()=>{
 const queries=['XABC','AB*','missing*','AB'];assert.deepEqual(await lookupAsync(queries,fixture),lookup(queries,fixture));
 assert.equal(await lookupAsync(['*'],index,()=>false),null);
 let current=true;setTimeout(()=>current=false,0);assert.equal(await lookupAsync(['*'],index,()=>current),null);
});
test('Слишком широкий повторный поиск не возвращает молча неполную таблицу',()=>{
 assert.throws(()=>lookup(Array(5).fill('*'),index),/500 000/);
});
