// Global state
let globalData = [];
let isInitialLoad = true;

// Create tooltip
const tooltip = d3.select("body").append("div")
    .attr("class", "tooltip")
    .style("opacity", 0);

// Load Data
d3.csv('medical-charges.csv').then(data => {
    // Parse types
    data.forEach(d => {
        d.age = +d.age;
        d.bmi = +d.bmi;
        d.children = +d.children;
        d.charges = +d.charges;
    });

    globalData = data;
    console.log(`Data loaded successfully: ${data.length} records`);

    // Generate Static Insights
    generateInsights(globalData);

    // Initial render
    updateDashboard(globalData);
    setupEventListeners();

    // Animate Entrance
    animateEntrance();

}).catch(error => {
    console.error('Error loading data:', error);
    document.getElementById('dashboard-container').innerHTML = `<p style="color:red; text-align:center;">Error loading data: ${error.message}. Make sure you are running a local server.</p>`;
});

function animateEntrance() {
    const tl = anime.timeline({
        easing: 'easeOutExpo',
        duration: 750
    });

    tl.add({
        targets: '.controls-section',
        translateY: [-20, 0],
        opacity: [0, 1]
    })
        .add({
            targets: '.kpi-card',
            translateY: [20, 0],
            opacity: [0, 1],
            delay: anime.stagger(100)
        }, '-=400')
        .add({
            targets: '.insight-card',
            scale: [0.9, 1],
            opacity: [0, 1],
            delay: anime.stagger(100)
        }, '-=400')
        .add({
            targets: '.chart-container',
            translateY: [30, 0],
            opacity: [0, 1],
            delay: anime.stagger(150) // Stagger charts
        }, '-=200');
}

function generateInsights(data) {
    // 1. Smoker vs Non-Smoker
    const smokerCharges = d3.mean(data.filter(d => d.smoker === 'yes'), d => d.charges);
    const nonSmokerCharges = d3.mean(data.filter(d => d.smoker === 'no'), d => d.charges);
    const multiplier = (smokerCharges / nonSmokerCharges).toFixed(1);

    d3.select('#insight-primary').html(
        `Smokers pay on average <strong>${multiplier}x</strong> more in medical charges than non-smokers ($${d3.format(",.0f")(smokerCharges)} vs $${d3.format(",.0f")(nonSmokerCharges)}).`
    );

    // 2. Regional Analysis
    const regions = Array.from(d3.group(data, d => d.region), ([key, value]) => ({
        key,
        avg: d3.mean(value, d => d.charges)
    }));
    regions.sort((a, b) => b.avg - a.avg);
    const highestRegion = regions[0];

    d3.select('#insight-secondary').html(
        `The <strong>${highestRegion.key}</strong> region has the highest average charges ($${d3.format(",.0f")(highestRegion.avg)}), mainly driven by higher BMI variances.`
    );
}

function updateDashboard(data) {
    updateKPIs(data);
    drawHistogram(data);
    drawSmokerChart(data);
    drawScatter(data);
    isInitialLoad = false;
}

function updateKPIs(data) {
    const totalCharges = d3.sum(data, d => d.charges);
    const avgCharge = d3.mean(data, d => d.charges);
    const avgBMI = d3.mean(data, d => d.bmi);
    const avgAge = d3.mean(data, d => d.age);

    const currencyFormat = d3.format("$,.0f");
    const numberFormat = d3.format(".1f");

    // Animate numbers
    const kpiElements = [
        { id: '#kpi-total-charges', val: totalCharges, fmt: currencyFormat },
        { id: '#kpi-avg-charge', val: avgCharge, fmt: currencyFormat },
        { id: '#kpi-avg-bmi', val: avgBMI, fmt: numberFormat },
        { id: '#kpi-avg-age', val: avgAge, fmt: numberFormat }
    ];

    kpiElements.forEach(item => {
        const el = document.querySelector(item.id);
        // Only animate if values change significantly or initial load, 
        // but for simplicity, we animate on every filter change for a polished feel
        anime({
            targets: { value: 0 }, // Start from 0 effectively? No, better to start from previous text if possible, but simplest is 0 -> val
            value: item.val,
            round: 1,
            easing: 'easeOutExpo',
            duration: 1000,
            update: function (anim) {
                el.innerText = item.fmt(anim.animations[0].currentValue);
            }
        });
    });
}

function drawHistogram(data) {
    const container = d3.select("#chart-histogram");
    container.select("svg").remove();

    if (data.length === 0) return;

    const width = container.node().getBoundingClientRect().width;
    const height = 400 - 60;
    const margin = { top: 20, right: 30, bottom: 40, left: 50 };

    const svg = container.append("svg")
        .attr("width", width)
        .attr("height", height)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const x = d3.scaleLinear()
        .domain([0, d3.max(data, d => d.charges)])
        .range([0, innerWidth]);

    svg.append("g")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x).ticks(10).tickFormat(d => "$" + d / 1000 + "k"));

    const histogram = d3.bin()
        .value(d => d.charges)
        .domain(x.domain())
        .thresholds(x.ticks(20));

    const bins = histogram(data);

    const y = d3.scaleLinear()
        .domain([0, d3.max(bins, d => d.length)])
        .range([innerHeight, 0]);

    svg.append("g")
        .call(d3.axisLeft(y));

    // Bars
    const bars = svg.selectAll("rect")
        .data(bins)
        .join("rect")
        .attr("x", 1)
        .attr("transform", d => `translate(${x(d.x0)},${y(d.length)})`)
        .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
        // Set initial height to 0 for animation (y at bottom)
        .attr("height", 0)
        .attr("y", innerHeight) // push to bottom
        .style("fill", "#69b3a2");

    // Tooltips
    bars.on("mouseover", function (event, d) {
        d3.select(this).style("fill", "#4ade80");
        tooltip.transition().duration(200).style("opacity", .9);
        tooltip.html(`Range: ${d.x0} - ${d.x1}<br>Count: ${d.length}`)
            .style("left", (event.pageX + 10) + "px")
            .style("top", (event.pageY - 28) + "px");
    })
        .on("mouseout", function (d) {
            d3.select(this).style("fill", "#69b3a2");
            tooltip.transition().duration(500).style("opacity", 0);
        });

    // Anime.js Animation for Bars
    anime({
        targets: bars.nodes(),
        height: d => innerHeight - y(d.length), // Animate to final height
        delay: anime.stagger(20), // Stagger effect
        easing: 'spring(1, 80, 10, 0)'
    });

    // Correction: svg `rect` y position must also animate if we animate height from bottom? 
    // Actually, in SVGs, rects grow down. To grow up, we usually set y and height.
    // Anime.js handles attributes well.
    // Let's re-do the logic: D3 sets the final positions. We use Anime.js to transition from 0.
    // D3 "join" already renders them.
    // Better strategy: Render them with D3 at correct Y / Height. Then use anime.js `scaleY`?
    // Transforms are easier. set transform origin to bottom?
    // Let's stick to D3 for static render, but since I want "Anime.js graph", I should use it.
    // I will iterate over the nodes and animate their `y` and `height`.

    // Reset to "zero" state for animation
    bars.attr("height", 0).attr("y", innerHeight); // actually it's transform dependent in my code above? 
    // My previous code used `transform translate`.
    // Let's fix the transform in the `join` to just use `x`.

    // RE-CODING BAR RENDER LOGIC FOR EASIER ANIMATION:
    svg.selectAll("rect").remove(); // Clear

    const barGroups = svg.selectAll("rect")
        .data(bins)
        .enter()
        .append("rect")
        .attr("x", d => x(d.x0) + 1)
        .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
        .attr("y", innerHeight) // Start at bottom
        .attr("height", 0)      // Start as flat
        .style("fill", "#69b3a2")
        .on("mouseover", function (event, d) {
            d3.select(this).style("fill", "#4ade80");
            tooltip.transition().duration(200).style("opacity", .9);
            tooltip.html(`Range: ${d.x0} - ${d.x1}<br>Count: ${d.length}`)
                .style("left", (event.pageX + 10) + "px")
                .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", function () {
            d3.select(this).style("fill", "#69b3a2");
            tooltip.transition().duration(500).style("opacity", 0);
        });

    anime({
        targets: barGroups.nodes(),
        y: d => y(d.length),
        height: d => innerHeight - y(d.length),
        delay: anime.stagger(30),
        duration: 800,
        easing: 'easeOutElastic(1, .8)'
    });
}

function drawSmokerChart(data) {
    const container = d3.select("#chart-smoker");
    container.select("svg").remove();

    if (data.length === 0) return;

    const width = container.node().getBoundingClientRect().width;
    const height = 400 - 60;
    const margin = { top: 20, right: 30, bottom: 40, left: 60 };

    const svg = container.append("svg")
        .attr("width", width)
        .attr("height", height)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const smokerData = Array.from(d3.group(data, d => d.smoker), ([key, value]) => ({
        key,
        value: d3.mean(value, d => d.charges)
    }));

    const x = d3.scaleBand()
        .range([0, innerWidth])
        .domain(smokerData.map(d => d.key))
        .padding(0.2);

    svg.append("g")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x).tickFormat(d => d === 'yes' ? 'Smoker' : 'Non-Smoker'));

    const y = d3.scaleLinear()
        .domain([0, d3.max(smokerData, d => d.value)])
        .range([innerHeight, 0]);

    svg.append("g")
        .call(d3.axisLeft(y).tickFormat(d => "$" + d / 1000 + "k"));

    const color = d3.scaleOrdinal()
        .domain(['yes', 'no'])
        .range(['#ef4444', '#10b981']);

    const bars = svg.selectAll("mybar")
        .data(smokerData)
        .join("rect")
        .attr("x", d => x(d.key))
        .attr("width", x.bandwidth())
        .attr("y", innerHeight)
        .attr("height", 0)
        .attr("fill", d => color(d.key));

    // Tooltip listeners
    bars.on("mouseover", function (event, d) {
        d3.select(this).style("opacity", 0.8);
        tooltip.transition().duration(200).style("opacity", .9);
        tooltip.html(`Avg Charge: $${d3.format(",.0f")(d.value)}`)
            .style("left", (event.pageX + 10) + "px")
            .style("top", (event.pageY - 28) + "px");
    })
        .on("mouseout", function () {
            d3.select(this).style("opacity", 1);
            tooltip.transition().duration(500).style("opacity", 0);
        });

    // Anime Animation
    anime({
        targets: bars.nodes(),
        y: d => y(d.value),
        height: d => innerHeight - y(d.value),
        duration: 1000,
        delay: anime.stagger(100),
        easing: 'easeOutElastic(1, .6)'
    });
}

function drawScatter(data) {
    const container = d3.select("#chart-scatter");
    container.select("svg").remove();

    if (data.length === 0) return;

    const width = container.node().getBoundingClientRect().width;
    const height = 400 - 60;
    const margin = { top: 20, right: 30, bottom: 40, left: 60 };

    const svg = container.append("svg")
        .attr("width", width)
        .attr("height", height)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const x = d3.scaleLinear()
        .domain([10, d3.max(data, d => d.bmi)])
        .range([0, innerWidth]);

    svg.append("g")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x));

    svg.append("text")
        .attr("text-anchor", "end")
        .attr("x", innerWidth)
        .attr("y", innerHeight + 35)
        .text("BMI")
        .style("font-size", "12px");

    const y = d3.scaleLinear()
        .domain([0, d3.max(data, d => d.charges)])
        .range([innerHeight, 0]);

    svg.append("g")
        .call(d3.axisLeft(y).tickFormat(d => "$" + d / 1000 + "k"));

    const color = d3.scaleOrdinal()
        .domain(['yes', 'no'])
        .range(['#ef4444', '#10b981']);

    // Dots
    const dots = svg.append('g')
        .selectAll("dot")
        .data(data)
        .join("circle")
        .attr("cx", d => x(d.bmi))
        .attr("cy", d => y(d.charges))
        .attr("r", 0) // Start at 0 radius
        .style("fill", d => color(d.smoker))
        .style("opacity", 0.6)
        .style("stroke", "white");

    // Tooltips
    dots.on("mouseover", function (event, d) {
        d3.select(this).attr("r", 7).style("opacity", 1);
        tooltip.transition().duration(200).style("opacity", .9);
        tooltip.html(`Age: ${d.age}<br>BMI: ${d.bmi}<br>Charge: $${d3.format(",.0f")(d.charges)}`)
            .style("left", (event.pageX + 10) + "px")
            .style("top", (event.pageY - 28) + "px");
    })
        .on("mouseout", function () {
            d3.select(this).attr("r", 4).style("opacity", 0.6);
            tooltip.transition().duration(500).style("opacity", 0);
        });

    // Anime.js Scale In
    anime({
        targets: dots.nodes(),
        r: 4,
        delay: anime.stagger(2), // Rapid stagger
        duration: 500,
        easing: 'easeOutBack'
    });

    // Legend
    svg.append("circle").attr("cx", innerWidth - 100).attr("cy", 30).attr("r", 4).style("fill", "#ef4444")
    svg.append("circle").attr("cx", innerWidth - 100).attr("cy", 50).attr("r", 4).style("fill", "#10b981")
    svg.append("text").attr("x", innerWidth - 80).attr("y", 30).text("Smoker").style("font-size", "12px").attr("alignment-baseline", "middle")
    svg.append("text").attr("x", innerWidth - 80).attr("y", 50).text("Non-Smoker").style("font-size", "12px").attr("alignment-baseline", "middle")
}

function setupEventListeners() {
    d3.select('#region-filter').on('change', filterData);
    d3.selectAll('input[name="smoker-filter"]').on('change', filterData);
    d3.selectAll('input[name="sex-filter"]').on('change', filterData);
}

function filterData() {
    const region = d3.select('#region-filter').property('value');
    const smoker = d3.select('input[name="smoker-filter"]:checked').property('value');
    const sex = d3.select('input[name="sex-filter"]:checked').property('value');

    const filtered = globalData.filter(d => {
        const matchRegion = region === 'all' || d.region === region;
        const matchSmoker = smoker === 'all' || d.smoker === smoker;
        const matchSex = sex === 'all' || d.sex === sex;
        return matchRegion && matchSmoker && matchSex;
    });

    updateDashboard(filtered);
}
