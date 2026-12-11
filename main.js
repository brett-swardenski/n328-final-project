// 1. CONSTANTS, MARGINS & SHARED COLOR SCALES
const tooltip = d3.select("#tooltip");
const formatInt = d3.format(",");
const formatDate = d3.timeFormat("%Y-%m-%d");

const margin = { top: 30, right: 165, bottom: 50, left: 65 };
const width = 700 - margin.left - margin.right;
const height = 340 - margin.top - margin.bottom;

const parseDate = d3.timeParse("%Y-%m-%d");
let allData = []; // Stores parsed rows globally so filters can reuse them

// 2. LOAD & PARSE CSV ONCE
const topGenres = new Set(["Pop", "Metal", "Alternative", "Brazilian Music", "Asian Music", "Reggaeton", "Other"]);
const genreColor = d3.scaleOrdinal()
    .domain(topGenres)
    .range(["#E8648A", "#7E4F9E", "#497EC2", "#DFB43A", "#34AD9C", "#EE7E36", "#8E96A0"]);

const tierOrder = ["Mega-Hit (Rank >=900k)", "High (700k-899k)", "Moderate (500k-699k)", "Niche (<500k)"]
const tierColor = d3.scaleOrdinal()
  .domain(tierOrder)
  .range(["#00d300", "#91d50a", "#ebe825", "#e24414"]);

const durationBracket = ["<2:30", "2:30-3:00", "3:00-3:30", "3:30-4:00", "4:00-4:30", "4:30-5:00", ">5:00"];

function getDurationBracket(duration_sec) {
  if (duration_sec < 150) return "<2:30";
  if (duration_sec < 180) return "2:30-3:00";
  if (duration_sec < 210) return "3:00-3:30";
  if (duration_sec < 240) return "3:30-4:00";
  if (duration_sec < 270) return "4:00-4:30";
  if (duration_sec < 300) return "4:30-5:00";
  return ">5:00";
  }

d3.csv("music_streaming_hits_charts_2026.csv", (d) => {
  return {
    title: d.track_title,
    artist: d.artist_name,
    genre: topGenres.has(d.primary_genre) ? d.primary_genre : "Other",
    popularity_tier: d.popularity_tier,
    deezer_rank: +d.deezer_rank,
    duration: +d.duration_sec,
    duration_bracket: getDurationBracket(+d.duration_sec),
    release_date: parseDate(d.release_date) // parses "YYYY-MM-DD" into a Date object
  };
}).then((data) => {
  allData = data;
  console.log("Loaded rows:", allData.length);
  console.table(allData.slice(0, 5));

  d3.select("#genre-select")
  .selectAll("option.dynamic")
  .data(Array.from(topGenres))
  .join("option")
  .attr("class", "dynamic")
  .attr("value", (d) => d)
  .text((d) =>d);

  d3.select("#tier-select")
  .selectAll("option.dynamic")
  .data(tierOrder)
  .join("option")
  .attr("class", "dynamic")
  .attr("value", (d) => d)
  .text((d) => d);

  d3.select("#genre-select").on("change", updateDashboard);
  d3.select("#tier-select").on("change", updateDashboard);
  d3.select("#hide-other").on("change", updateDashboard);

  d3.select("#chart-select").on("change", updateChartVisibility);
  // Initial render of all charts
  updateDashboard();
  updateChartVisibility();
});

// 3. FILTER & UPDATE COORDINATOR
  function updateDashboard() {
    const selectedGenre = d3.select("#genre-select").property("value");
    const selectedTier = d3.select("#tier-select").property("value");
    const hideOther = d3.select("#hide-other").property("checked");

    const filteredData = allData.filter((d) => {
      const matchesGenre = selectedGenre === "All" || d.genre === selectedGenre;
      const matchesFormat = selectedTier === "All" || d.popularity_tier === selectedTier;
      const matchesOther = !hideOther || d.genre !== "Other";
      return matchesGenre && matchesFormat && matchesOther;
    });

    drawChart1(filteredData);
    drawChart2(filteredData);
    drawChart3(filteredData); 
    
    updateChartVisibility();
  };
  
  function updateChartVisibility() {
    const selectedChart = d3.select("#chart-select").property("value");

    d3.selectAll(".chart-card").style("display", function () {
      return this.id === selectedChart ? "block" : "none";
    })
  }
//-----------------------------------------------------------------------------------------

// 4. INDIVIDUAL CHART FUNCTIONS (D3 Margin Convention)
//Question 1 Grouped Bar Graph ------------------------------------------------------------
function drawChart1(data) {
  d3.select("#chart-1").selectAll("*").remove(); // Clears old SVG on redraw

  const svg = d3.select("#chart-1")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // Scales, axes, and bars go inside this 'svg' group

  const tierMeans = d3.rollups(
    data,
    (v) => d3.mean(v, (d) => d.deezer_rank),
    (d) => d.genre
  ).sort((a, b) => d3.descending(a[1], b[1]));

  const sortedTiers = tierMeans.map((d) => d[0]);

  const countsMap = d3.rollup(
    data,
    (v) => v.length,
    (d) => d.genre,
    (d) => d.popularity_tier
  );

  const groupedData = sortedTiers.map((genre) => ({
    genre,
    values: tierOrder.map((tier) => ({
      genre,
      tier,
      count: countsMap.get(genre)?.get(tier) ?? 0
    }))
  }));

  const x0 = d3.scaleBand()
    .domain(sortedTiers)
    .range([0, width])
    .paddingInner(0.2)
    .paddingOuter(0.1);

  const x1 = d3.scaleBand()
    .domain(tierOrder)
    .range([0, x0.bandwidth()])
    .padding(0.08);

  const maxCount = d3.max(groupedData, (g) => d3.max(g.values, (d) => d.count)) || 0;

  const y = d3.scaleLinear()
    .domain([0, maxCount])
    .nice()
    .range([height, 0]);

  svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x0));

  svg.append("g")
    .call(d3.axisLeft(y));

  const songGroups = svg.selectAll(".song-group")
    .data(groupedData)
    .join("g")
    .attr("class", "song-group")
    .attr("transform", (d) => `translate(${x0(d.genre)},0)`);

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height + margin.bottom - 8)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Genre (Sorted by Popularity)");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -margin.left + 16)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Song Count");

  //Chart 1 Legend
  const legend = svg.append("g")
    .attr("class", "legend")
    .attr("transform", `translate(${width +15}, 0)`);

  const legendRows = legend.selectAll(".legend-row")
    .data(tierOrder)
    .join("g")
    .attr("class", "legend-row")
    .attr("transform", (d, i) => `translate(0, ${i * 20})`);

  legendRows.append("rect")
    .attr("width", 12)
    .attr("height", 12)
    .attr("fill", (d) => tierColor(d));

  legendRows.append("text")
    .attr("x", 18)
    .attr("y", 10)
    .style("font-size", "11px")
    .text((d) => d);

  //Hover Interactive Feature
  songGroups.selectAll("rect")
  .data((d) => d.values)
  .join("rect")
  .attr("x", (d) => x1(d.tier))
  .attr("y", (d) => y(d.count))
  .attr("width", x1.bandwidth())
  .attr("height", (d) => height - y(d.count))
  .attr("fill", (d) => tierColor(d.tier))
  .on("mouseover", (event, d) => {
    tooltip
      .style("opacity", 1)
      .html(`
        <strong>${d.genre}</strong><br/>
        Popularity Tier: ${d.tier}<br/>
        # of Songs: ${formatInt(d.count)}
      `);
  })
  .on("mousemove", (event) => {
    tooltip
      .style("left", `${event.pageX + 12}px`)
      .style("top", `${event.pageY - 28}px`);
  })
  .on("mouseout", () => {
    tooltip.style("opacity", 0);
  });
}
//-----------------------------------------------------------------------------------

//Question 2 Scatter Plot -----------------------------------------------------------
function drawChart2(data) {
  // Clear container
  d3.select("#chart-2").selectAll("*").remove();

  // 1. ONE SVG & ONE INNER GROUP
  const outerSvg = d3.select("#chart-2")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const svg = outerSvg.append("g")
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  // 2. DEFINE CLIP PATH (Keeps zoomed circles inside plot area)
  svg.append("defs")
    .append("clipPath")
    .attr("id", "chart-clip")
    .append("rect")
    .attr("width", width)
    .attr("height", height);

  // 3. SCALES & AXES
  const validData = data.filter((d) => d.release_date instanceof Date && !isNaN(d.release_date));
  const timeExtent = validData.length > 0
    ? d3.extent(validData, (d) => d.release_date)
    : d3.extent(allData, (d) => d.release_date);

  const x = d3.scaleTime().domain(timeExtent).nice().range([0, width]);
  const y = d3.scaleLinear().domain([0, d3.max(validData, (d) => d.deezer_rank) || 0]).nice().range([height, 0]);

  // Append X Axis (Save reference to update on zoom!)
  const xAxisG = svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  // Append Y Axis
  svg.append("g").call(d3.axisLeft(y));

  // Axis Labels & Legend ...
    svg.append("text")
    .attr("x", width / 2)
    .attr("y", height + margin.bottom - 8)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Release Date");

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -margin.left + 16)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Deezer Rank");

  //Legend
  const legend = svg.append("g")
    .attr("class", "legend")
    .attr("transform", `translate(${width + 15}, 0)`);

  const legendRows = legend.selectAll(".legend-row")
    .data(topGenres)
    .join("g")
    .attr("class", "legend-row")
    .attr("transform", (d, i) => `translate(0, ${i * 20})`);

  legendRows.append("rect")
    .attr("width", 12)
    .attr("height", 12)
    .attr("fill", (d) => genreColor(d));

  legendRows.append("text")
    .attr("x", 18)
    .attr("y", 10)
    .style("font-size", "11px")
    .text((d) => d);


  // 4. BRUSH LAYER (Appended BEFORE circles so circles stay on top!)
  const brush = d3.brushX()
    .extent([[0, 0], [width, height]])
    .on("end", (event) => {
      if (!event.selection) return;

      const [x0Px, x1Px] = event.selection;
      x.domain([x.invert(x0Px), x.invert(x1Px)]);

      brushG.call(brush.move, null); // Hide gray selection box
      xAxisG.transition().duration(400).call(d3.axisBottom(x));
      circles.transition().duration(400).attr("cx", (d) => x(d.release_date));
    });

  const brushG = svg.append("g")
    .attr("class", "brush")
    .call(brush);

  // 5. DATA POINTS LAYER (Inside clip-path)
  const pointsLayer = svg.append("g")
    .attr("clip-path", "url(#chart-clip)");

  const circles = pointsLayer.selectAll("circle")
    .data(validData)
    .join("circle")
    .attr("cx", (d) => x(d.release_date))
    .attr("cy", (d) => y(d.deezer_rank))
    .attr("r", 3.5)
    .attr("fill", (d) => genreColor(d.genre))
    .attr("fill-opacity", 0.65);

  // Attach tooltips to circles selection
  circles
    .on("mouseover", (event, d) => {
      tooltip
        .style("opacity", 1)
        .html(`
          <strong>${d.title}</strong><br/>
          Artist: ${d.artist}<br/>
          Deezer Rank: ${formatInt(d.deezer_rank)}<br/>
          Date: ${formatDate(d.release_date)}
        `);
    })
    .on("mousemove", (event) => {
      tooltip
        .style("left", `${event.pageX + 12}px`)
        .style("top", `${event.pageY - 28}px`);
    })
    .on("mouseout", () => {
      tooltip.style("opacity", 0);
    });

  // 6. DOUBLE-CLICK RESET (Attached to outerSvg)
  outerSvg.on("dblclick", () => {
    x.domain(timeExtent).nice();
    xAxisG.transition().duration(400).call(d3.axisBottom(x));
    circles.transition().duration(400).attr("cx", (d) => x(d.release_date));
  });
}
//-----------------------------------------------------------------------

//Question 3 Multi-Panel Vertical Alignment -----------------------------
function drawChart3(data) {
  //Clean Slate
  d3.select("#chart-3").selectAll("*").remove();

  //New Construction
  const panelHeight = 140;
  const gap = 35;
  const totalInnerHeight = panelHeight * 2 + gap;

  const svg = d3.select("#chart-3")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", totalInnerHeight + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const statsMap = d3.rollup(
    data,
    (v) => ({
      avgMetric: d3.mean(v, (d) => d.deezer_rank),
      count: v.length
    }),
    (d) => d.duration_bracket
  );

  const bracketData = durationBracket.map((duration_bracket) => {
    const cell = statsMap.get(duration_bracket);
    return {
      duration_bracket,
      avgMetric: cell ? cell.avgMetric : 0,
      count: cell ? cell.count : 0
    };
  });

  const x = d3.scaleBand()
    .domain(durationBracket)
    .range([0, width])
    .padding(0.2);

  const yTop = d3.scaleLinear()
    .domain([0, d3.max(bracketData, (d) => d.avgMetric) || 0])
    .nice()
    .range([panelHeight, 0]);

  const yBottom = d3.scaleLinear()
    .domain([0, d3.max(bracketData, (d) => d.count) || 0])
    .nice()
    .range([panelHeight, 0]);

  const topPanel = svg.append("g");

  topPanel.append("g")
    .attr("transform", `translate(0,${panelHeight})`)
    .call(d3.axisBottom(x).tickFormat("")); // Shared ticks, labels shown on bottom panel

  topPanel.append("g")
    .call(d3.axisLeft(yTop).ticks(4));

  topPanel.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -panelHeight / 2)
    .attr("y", -margin.left + 16)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Avg Deezer Rank");

  const bottomPanel = svg.append("g")
    .attr("transform", `translate(0,${panelHeight + gap})`);

  bottomPanel.append("g")
    .attr("transform", `translate(0,${panelHeight})`)
    .call(d3.axisBottom(x));

  bottomPanel.append("g")
    .call(d3.axisLeft(yBottom).ticks(4));

  bottomPanel.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -panelHeight / 2)
    .attr("y", -margin.left + 16)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Song Count");

  bottomPanel.append("text")
    .attr("x", width / 2)
    .attr("y", panelHeight + margin.bottom - 8)
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Duration Time Bracket");

  //Hover Interactive Feature
  // Define once inside your draw function after creating topPanel and bottomPanel
  function addTooltip(selection) {
    selection
      .on("mouseover", (event, d) => {
        tooltip
          .style("opacity", 1)
          .html(`
            <strong>Duration: ${d.duration_bracket}</strong><br/>
            Avg Deezer Score: ${formatInt(Math.round(d.avgMetric || 0))}<br/>
            # of Songs: ${formatInt(d.count)}
          `);
      })
      .on("mousemove", (event) => {
        tooltip
          .style("left", `${event.pageX + 12}px`)
          .style("top", `${event.pageY - 28}px`);
      })
      .on("mouseout", () => {
        tooltip.style("opacity", 0);
      });
  }

  // Store both bar joins in variables and attach the tooltip to both
  const topBars = topPanel.selectAll(".top-bar")
    .data(bracketData)
    .join("rect")
    .attr("class", "top-bar")
    .attr("x", (d) => x(d.duration_bracket))
    .attr("y", (d) => yTop(d.avgMetric))
    .attr("width", x.bandwidth())
    .attr("height", (d) => panelHeight - yTop(d.avgMetric))
    .attr("fill", "#497EC2");

  const bottomBars = bottomPanel.selectAll(".bottom-bar")
    .data(bracketData)
    .join("rect")
    .attr("class", "bottom-bar")
    .attr("x", (d) => x(d.duration_bracket))
    .attr("y", (d) => yBottom(d.count))
    .attr("width", x.bandwidth())
    .attr("height", (d) => panelHeight - yBottom(d.count))
    .attr("fill", "#8E96A0");

  addTooltip(topBars);
  addTooltip(bottomBars);
}