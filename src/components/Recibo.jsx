import React, { useEffect } from 'react';
import { Button } from './ui/Button';
import { Card } from './ui/Layout';
import { ExportButtons } from './ExportButtons';
import { formatCurrency } from '../utils/salary';
import { APP_CONFIG } from '../constants';

export default function Recibo({ summary, onPrint }) {
  useEffect(() => {
    if (summary) {
      const element = document.getElementById('recibo');
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [summary]);

  if (!summary) return null;

  const {
    employeeName,
    month,
    year,
    hourlyRateData, // Cambiar de hourlyRate a hourlyRateData
    worked,
    regularPay,
    overtime,
    overtimePay,
    sunday,
    sundayPay,
    holiday,
    holidayPay,
    totalSalary,
    advances,
    expenses,
    expensesTotal,
    netSalary,
    comments
  } = summary;

  // Obtener los valores de tarifa por hora
  const { baseRate = 0, finalRate = 0, overtimeRate = 0 } = hourlyRateData || {};
  const hourlyRate = finalRate; // Para compatibilidad con el resto del componente

  return (
    <div id="recibo" className="max-w-xl mx-auto mt-6">
      <Card 
        title={`Recibo de sueldo – ${employeeName} – ${month} ${year}`}
        className="bg-gray-900 text-gray-100"
      >
        <SalaryTable
          hourlyRate={hourlyRate}
          overtimeRate={overtimeRate}
          worked={worked}
          regularPay={regularPay}
          overtime={overtime}
          overtimePay={overtimePay}
          sunday={sunday}
          sundayPay={sundayPay}
          holiday={holiday}
          holidayPay={holidayPay}
          totalSalary={totalSalary}
          expenses={expenses}
          expensesTotal={expensesTotal}
          advances={advances}
          netSalary={netSalary}
        />

        {comments && (
          <CommentsSection comments={comments} />
        )}

        <div className="mt-4 space-y-3">
          {/* Botones de exportación */}
          <div className="flex justify-center">
            <ExportButtons 
              summary={summary} 
              employeeName={employeeName}
              className="no-print"
            />
          </div>
          
          {/* Botón de imprimir */}
          <Button
            onClick={onPrint}
            variant="success"
            size="lg"
            className="w-full no-print"
          >
            Imprimir Recibo
          </Button>
        </div>
      </Card>
    </div>
  );
}

function SalaryTable({
  hourlyRate,
  overtimeRate,
  worked,
  regularPay,
  overtime,
  overtimePay,
  sunday,
  sundayPay,
  holiday,
  holidayPay,
  totalSalary,
  expenses,
  expensesTotal,
  advances,
  netSalary
}) {
  return (
    <table className="w-full table-fixed border-collapse border border-gray-400 mb-4 bg-white text-gray-900">
      <thead>
        <tr className="bg-gray-100">
          <th className="border border-gray-400 p-2">Concepto</th>
          <th className="border border-gray-400 p-2">Cantidad</th>
          <th className="border border-gray-400 p-2">Valor</th>
        </tr>
      </thead>

      {/* Conceptos de salario */}
        <SalaryConceptsSection
          hourlyRate={hourlyRate}
          overtimeRate={overtimeRate}
          worked={worked}
          regularPay={regularPay}
          overtime={overtime}
          overtimePay={overtimePay}
          sunday={sunday}
          sundayPay={sundayPay}
          holiday={holiday}
          holidayPay={holidayPay}
          totalSalary={totalSalary}
        />
        
      {/* Extras */}
      <ExtrasSection
        expenses={expenses}
        expensesTotal={expensesTotal}
        overtimeRate={overtimeRate}
      />

      {/* Descuentos */}
      <DeductionsSection
        advances={advances}
      />
      
      {/* Total final */}
      <FinalTotalSection netSalary={netSalary} />
    </table>
  );
}

function SalaryConceptsSection({
  hourlyRate,
  overtimeRate,
  worked,
  regularPay,
  overtime,
  overtimePay,
  sunday,
  sundayPay,
  holiday,
  holidayPay,
  totalSalary
}) {
  return (
    <tbody>
      <TableRow
        concept="Valor por Hora Regular"
        quantity={formatCurrency(hourlyRate)}
        value="—"
      />
      <TableRow
        concept="Valor por Hora Extra"
        quantity={formatCurrency(overtimeRate)}
        value="—"
      />
      <TableRow
        concept="Horas Trabajadas"
        quantity={`${worked} hs`}
        value={formatCurrency(regularPay)}
      />
      <TableRow
        concept="Horas Extras"
        quantity={`${overtime} hs`}
        value={formatCurrency(overtimePay)}
      />
      {sunday > 0 && (
        <TableRow
          concept="Días Domingos"
          quantity={`${sunday} días`}
          value={formatCurrency(sundayPay)}
        />
      )}
      {holiday > 0 && (
        <TableRow
          concept="Días Feriados"
          quantity={`${holiday} días`}
          value={formatCurrency(holidayPay)}
        />
      )}
      <TableRow
        concept="Sueldo total"
        value={formatCurrency(totalSalary)}
        isBold
        colSpan={2}
      />
    </tbody>
  );
}

function ExtrasSection({ expenses, expensesTotal }) {
  return (
    <tbody>
      <tr>
        <td colSpan={3} className="bg-gray-100 border border-gray-400 p-2 font-semibold">
          Extras
        </td>
      </tr>
      {expenses.map((expense, index) => (
        <TableRow
          key={index}
          concept={expense.description}
          quantity={formatCurrency(expense.amount)}
          value="—"
          isIndented
        />
      ))}
      <TableRow
        concept="Total Extras"
        value={formatCurrency(expensesTotal)}
        isBold
        colSpan={2}
      />
    </tbody>
  );
}

function DeductionsSection({ advances }) {
  const totalDeductions = advances;

  // Si no hay adelantos, no mostrar la sección
  if (advances === 0) {
    return null;
  }

  return (
    <tbody>
      <tr>
        <td colSpan={3} className="bg-gray-100 border border-gray-400 p-2 font-semibold">
          Descuentos
        </td>
      </tr>
      <TableRow
        concept="Adelantos"
        quantity={`-${formatCurrency(advances)}`}
        value="—"
      />
      <TableRow
        concept="Total Descuentos"
        value={`-${formatCurrency(totalDeductions)}`}
        isBold
        colSpan={2}
      />
    </tbody>
  );
}

function FinalTotalSection({ netSalary }) {
  return (
    <tbody>
      <TableRow
        concept="Total a pagar"
        value={formatCurrency(netSalary)}
        isBold
        colSpan={2}
        className="border-t border-gray-400"
      />
    </tbody>
  );
}

function TableRow({ 
  concept, 
  quantity, 
  value, 
  isBold = false, 
  isIndented = false, 
  colSpan = null,
  className = ""
}) {
  const cellClass = `border border-gray-400 p-2 ${isBold ? 'font-semibold' : ''} ${className}`;
  const conceptClass = `${cellClass} ${isIndented ? 'pl-6' : ''}`;

  if (colSpan) {
    return (
      <tr className={isBold ? 'font-semibold' : ''}>
        <td colSpan={colSpan} className={conceptClass}>
          {concept}
        </td>
        <td className={cellClass}>
          {value}
        </td>
      </tr>
    );
  }

  return (
    <tr className={isBold ? 'font-semibold' : ''}>
      <td className={conceptClass}>
        {concept}
      </td>
      <td className={cellClass}>
        {quantity}
      </td>
      <td className={cellClass}>
        {value}
      </td>
    </tr>
  );
}

function CommentsSection({ comments }) {
  return (
    <div className="italic mt-4 text-gray-200">
      <strong>Comentarios:</strong>
      <div className="mt-1 whitespace-pre-wrap bg-gray-100 p-2 rounded text-gray-800">
        {comments}
      </div>
    </div>
  );
}
