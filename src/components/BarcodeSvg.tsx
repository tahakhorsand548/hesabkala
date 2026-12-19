import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export function BarcodeSvg({
  value,
  height = 36,
  width = 1.6,
  displayValue = false,
  fontSize = 10,
  className = '',
}: {
  value: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  fontSize?: number;
  className?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        width,
        height,
        displayValue,
        fontSize,
        margin: 0,
        background: '#ffffff',
        lineColor: '#111827',
        textMargin: 2,
      });
    } catch {
      // ignore invalid characters
    }
  }, [value, height, width, displayValue, fontSize]);

  return <svg ref={svgRef} className={className} aria-label={`بارکد ${value}`} />;
}
