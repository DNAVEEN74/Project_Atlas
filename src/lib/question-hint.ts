const hints: Record<'QUANT' | 'REASONING', Record<string, string>> = {
    QUANT: {
        algebra: 'Rewrite the expression in terms of the quantities given. Look for factors or identities before expanding.',
        average: 'Convert each average into a total using its group size. Combine the totals before dividing.',
        boat_stream: 'Separate the still-water speed from the current. Add the current downstream and subtract it upstream.',
        compound_interest: 'Count the compounding periods and use the rate per period.',
        coordinate_geometry: 'Plot the points and identify which distances, slopes, or coordinate differences you need.',
        data_interpretation: 'Check the units and labels, then pull out only the values asked for before calculating.',
        geometry: 'Mark the given lengths and angles on a sketch. Look for parallel lines, equal angles, or similar triangles.',
        hcf_lcm: 'Factor the numbers. Use common prime factors for the HCF and the highest required powers for the LCM.',
        height_distance: 'Draw a right triangle with a horizontal reference line. Label the angle and the known side.',
        mensuration_2d: 'Break the shape into familiar figures. Check whether the question asks for area or boundary length.',
        mensuration_3d: 'Label the dimensions on a sketch and check whether the question asks for volume or surface area.',
        mixture_alligation: 'Track the amount of the relevant ingredient and the total amount in each mixture.',
        number_system: 'Write down the key divisibility or remainder condition. Simplify it before checking candidates.',
        partnership: 'Compare each investment multiplied by the time it remained in the business.',
        percentage: 'Identify the base for each percentage. The base can change between successive steps.',
        pipes_cistern: 'Express each pipe as a fraction of the tank per unit of time. Treat outlets as negative rates.',
        power_indices: 'Rewrite powers with a common base where possible before applying exponent rules.',
        profit_loss: 'Label cost, marked, and selling prices separately. Check which price is the base for each percentage.',
        ratio_proportion: 'Represent each ratio term as a common multiple, then use the given total or difference to find that multiple.',
        simple_interest: 'Keep principal, interest, and final amount separate. Match the time unit to the stated rate.',
        simplification: 'Simplify brackets and powers first. Cancel common factors before multiplying large fractions.',
        speed_distance_time: 'Use consistent units. Work out the distance and time for each leg before combining them.',
        statistics: 'Arrange the observations or build a frequency table before choosing the statistic to calculate.',
        time_work: 'Express each worker’s contribution as work per unit of time. Add rates for people working together.',
        trigonometry: 'Rewrite the expression with a common set of trig functions. Look for an identity that cancels terms.',
    },
    REASONING: {
        analogy: 'Describe the relationship in the first pair and check that the same rule fits the second pair.',
        blood_relations: 'Draw a small family tree. Keep each person’s generation and relationship direction clear.',
        classification: 'Find a property shared by most choices and check which choice breaks that rule.',
        clock_calendar: 'Mark the starting time or date. Track how the hands move or how the weekdays repeat.',
        coding_decoding: 'Compare the examples position by position. Check whether the same shift or rearrangement fits each example.',
        counting_figures: 'Count the smallest shapes first, then count larger shapes formed by combining them.',
        dice_cube: 'Mark which faces touch. Use the shared faces in different views to compare orientations.',
        direction_sense: 'Trace each move on a north-east-south-west sketch and mark the current direction after every turn.',
        embedded_figures: 'Pick a distinctive corner or junction and trace the connected segments from that point.',
        figure_series: 'Track one feature at a time across the frames, such as position, rotation, or shading.',
        mathematical_operation: 'Replace the symbols or numbers according to the stated rule before evaluating the expression.',
        mirror_water_image: 'Identify the reflection axis. Only positions perpendicular to that axis reverse.',
        missing_number: 'Test a simple rule across the completed groups before applying it to the missing entry.',
        order_ranking: 'Mark the direction from which each rank is measured before placing people on one ordered line.',
        paper_cutting: 'Undo one fold at a time. Reflect each cut across the crease you just opened.',
        series: 'Compare consecutive terms first. If one rule does not fit, check odd and even positions separately.',
        sitting_arrangement: 'Place the most definite clues first and leave open positions for relative clues.',
        statement_conclusion: 'Check what must follow from the statements alone. Look for a counterexample to each conclusion.',
        syllogism: 'Draw the set relationships. A conclusion must hold in every diagram that satisfies the premises.',
        venn_diagram: 'Decide which groups can overlap or contain one another before drawing the diagram.',
        word_formation: 'Track the available letters and their counts. Check each condition on order or placement separately.',
    },
};

export function getQuestionHint(question: { subject: keyof typeof hints; pattern: string; hint?: string }) {
    const authored = question.hint?.trim();
    if (authored) return authored;

    const subjectHints = hints[question.subject];
    return subjectHints && Object.hasOwn(subjectHints, question.pattern) ? subjectHints[question.pattern] : null;
}
