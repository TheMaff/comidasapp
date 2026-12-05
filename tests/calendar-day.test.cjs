const assert = require('node:assert/strict');
const test = require('node:test');
const { execFileSync } = require('node:child_process');
const mod = require.resolve('../.pilot-test/domain/value-objects/calendar-day');
const {
    addCalendarDays, calendarDayCount, calendarMonthEnd, calendarMonths, isCalendarDay,
} = require(mod);

test('valida fechas reales e incluye el primer y último día del rango', () => {
    assert.equal(isCalendarDay('2028-02-29'),true);
    for (const value of ['2026-02-29','2026-04-31','2026-4-01','2026-01-01T00:00:00Z']) {
        assert.equal(isCalendarDay(value),false);
    }
    assert.equal(calendarDayCount('2027-12-31','2028-01-02'),3);
    assert.throws(() => calendarDayCount('2028-01-02','2028-01-01'),RangeError);
    assert.equal(addCalendarDays('2028-03-01',-1),'2028-02-29');
    assert.equal(calendarMonthEnd('2027-12-31',2),'2028-02-29');
});

test('mantiene los días en orden y alinea la grilla de lunes a domingo', () => {
    const [jan,feb] = calendarMonths('2026-01-30','2026-02-03');
    assert.deepEqual(jan.dates,['','','','','2026-01-30','2026-01-31','']);
    assert.deepEqual(feb.dates,['','','','','','','2026-02-01','2026-02-02','2026-02-03','','','','','']);
});

test('el cambio de hora en Chile no quita ni agrega un día al calendario', () => {
    const source = `
      const {localDay,addCalendarDays,calendarDayCount}=require(${JSON.stringify(mod)});
      const before=new Date('2026-09-05T07:00:00Z'), after=new Date('2026-09-06T07:00:00Z');
      console.log(JSON.stringify({
        offsets:[before.getTimezoneOffset(),after.getTimezoneOffset()],
        local:localDay(new Date('2026-09-06T02:00:00Z')),
        end:addCalendarDays('2026-09-05',2), span:calendarDayCount('2026-09-05','2026-09-07'),
      }));
    `;
    const result = JSON.parse(execFileSync(process.execPath,['-e',source],{encoding:'utf8',env:{...process.env,TZ:'America/Santiago'}}));
    assert.notEqual(...result.offsets);
    assert.equal(result.local,'2026-09-05');
    assert.equal(result.end,'2026-09-07');
    assert.equal(result.span,3);
});
