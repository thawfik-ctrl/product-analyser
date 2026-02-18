
import React from 'react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts';

interface ScoreChartProps {
  scores: {
    performance: number;
    buildQuality: number;
    userSatisfaction: number;
    complaintRisk: number;
    valueRatio: number;
  };
  isDarkMode?: boolean;
}

const ScoreChart: React.FC<ScoreChartProps> = ({ scores, isDarkMode = false }) => {
  const data = [
    { subject: 'Performance', A: scores.performance * 10, fullMark: 100 },
    { subject: 'Build Quality', A: scores.buildQuality * 10, fullMark: 100 },
    { subject: 'Satisfaction', A: scores.userSatisfaction * 10, fullMark: 100 },
    { subject: 'Complaints', A: scores.complaintRisk * 10, fullMark: 100 },
    { subject: 'Value', A: scores.valueRatio * 10, fullMark: 100 },
  ];

  const gridColor = isDarkMode ? "#334155" : "#e2e8f0";
  const textColor = isDarkMode ? "#94a3b8" : "#64748b";
  const radarFill = isDarkMode ? "#818cf8" : "#4f46e5";

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="80%" data={data}>
          <PolarGrid stroke={gridColor} />
          <PolarAngleAxis dataKey="subject" tick={{ fill: textColor, fontSize: 12 }} />
          <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name="Product Score"
            dataKey="A"
            stroke={radarFill}
            fill={radarFill}
            fillOpacity={0.6}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default ScoreChart;
